import { describe, expect, it } from 'vitest';
import { judgeHangup } from '../src/checks/hangup.ts';
import { ptySupport, type PtyResult } from '../src/core/pty.ts';
import { cliprobe, endsWith, first, fixture, probeJson, runCheck, running } from './helpers/cli.ts';

const node = process.execPath;
const only = { checks: ['hangup'] };

interface HangupJson {
    verdict: string;
    reason: string;
    evidence?: string;
    details: { closedAfterMs: number | null; survived: boolean | null; leftRunning: string[] };
}

async function probe(
    command: readonly string[]
): Promise<{ status: number | null; result: HangupJson }> {
    const { status, report } = await probeJson(command, only);
    return { status, result: first(report) as unknown as HangupJson };
}

const hupFixture = (name: string): string[] => [node, fixture(`hangup/${name}`)];

describe.skipIf(!ptySupport().ok)('hangup: fixtures', () => {
    it.each([
        ['default', 'pass', /ended when its terminal closed and left nothing running/],
        ['graceful', 'pass', /left nothing running/],
        ['stdin-end', 'pass', /left nothing running/],
        ['child', 'pass', /left nothing running/],
        ['ignores', 'warn', /still running 3 s after its terminal closed/],
        ['detached', 'warn', /ended when its terminal closed but left 1 process running/],
        ['quick', 'skip', /finished before its terminal closed/],
    ])('%s -> %s', async (name, verdict, reason) => {
        const { result } = await probe(hupFixture(name));
        expect(result.reason).toMatch(reason);
        expect(result.verdict).toBe(verdict);
    });

    it('follows the system when a program writes to the closed terminal', async () => {
        const { result } = await probe(hupFixture('writes'));
        expect(result.verdict).toBe(process.platform === 'linux' ? 'pass' : 'warn');
    });

    it('names what it left running, and kills it', async () => {
        const { result } = await probe(hupFixture('detached'));
        expect(result.evidence).toMatch(/^still running: .*hangup-detached$/);
        expect(result.details.leftRunning).toHaveLength(1);
        expect(result.details.survived).toBe(false);
        expect(running(endsWith('hangup-detached'))).toEqual([]);
    });

    it('only warns, so the exit code stays 0, and kills the program', async () => {
        const { status, result } = await probe(hupFixture('ignores'));
        expect(status).toBe(0);
        expect(result.details).toMatchObject({ survived: true, leftRunning: [] });
        expect(result.details.closedAfterMs).toBeGreaterThanOrEqual(1000);
        expect(running(endsWith(fixture('hangup/ignores')))).toEqual([]);
    });

    it('records nothing for a program that finished first', async () => {
        const { result } = await probe(hupFixture('quick'));
        expect(result.details).toEqual({ closedAfterMs: null, survived: null, leftRunning: [] });
    });

    it('shows the reason in human output', async () => {
        const r = await cliprobe(['--check', 'hangup', '--', ...hupFixture('detached')]);
        expect(r.stdout).toMatch(/WARN .*(?:\n +)?.*left 1 process running/);
    });
});

describe('hangup: without running anything', () => {
    it('reports a missing command as could-not-run', async () => {
        const [result] = await runCheck('hangup', ['cliprobe-no-such-command-xyz', 'watch']);
        expect(result?.verdict).toBe('error');
    });

    it('skips once when there are no probe args', async () => {
        const { report } = await probeJson([node], only);
        expect(report.results).toHaveLength(1);
        expect(first(report)).toMatchObject({ verdict: 'skip', invocation: [node] });
        expect(first(report).reason).toMatch(/needs a probe that keeps running.*--probe/);
    });
});

describe.skipIf(!ptySupport().ok)('hangup: real tools', () => {
    it.each([
        ['sleep', ['sleep', '30']],
        ['tail -f', ['tail', '-f', '/dev/null']],
        ['a filter waiting on stdin', ['cat', '-']],
        ['a shell that waits on its command', ['sh', '-c', 'sleep 30; echo done']],
        ['a shell with a background job', ['sh', '-c', 'sleep 31 & sleep 30']],
        ['node with a timer', [node, '-e', 'setInterval(() => {}, 1000)']],
    ])('%s passes', async (_name, command) => {
        expect((await probe(command)).result.verdict).toBe('pass');
    });

    it('a program told to ignore SIGHUP survives', async () => {
        const { result } = await probe(['sh', '-c', "trap '' HUP; exec sleep 76"]);
        expect(result.verdict).toBe('warn');
        expect(result.reason).toMatch(/right only for a daemon/);
        expect(running((line) => line === 'sleep 76')).toEqual([]);
    });

    it('a command started with nohup is left running', async () => {
        const { result } = await probe(['sh', '-c', 'nohup sleep 78 >/dev/null 2>&1; echo end']);
        expect(result.verdict).toBe('warn');
        expect(result.evidence).toBe('still running: sleep 78');
        expect(running((line) => line === 'sleep 78')).toEqual([]);
    });
});

describe('judgeHangup', () => {
    const base: PtyResult = {
        output: '',
        exitCode: null,
        timedOut: false,
        scriptStderr: '',
        truncated: false,
        leftRunning: [],
    };

    it('reports a program that could not start', () => {
        expect(judgeHangup({ ...base, spawnError: 'no' })).toEqual({
            verdict: 'error',
            reason: 'could not start: no',
        });
    });

    it('names the program first when it and its children survive', () => {
        const j = judgeHangup({
            ...base,
            closedMs: 1000,
            survived: true,
            leftRunning: [{ pid: 2, command: 'node worker.js' }],
        });
        expect(j.reason).toMatch(/^still running 3 s/);
    });

    it('adds why a probe that failed at once may not have run as intended', () => {
        const j = judgeHangup({ ...base, exitCode: 2, output: 'unknown command\n' });
        expect(j.verdict).toBe('skip');
        expect(j.reason).toMatch(/exited 2/);
    });
});
