import { describe, expect, it } from 'vitest';
import { judge } from '../src/checks/write-error.ts';
import { hasDevFull, type RunResult } from '../src/core/run.ts';
import { BIN, first, fixture, probeJson, runCheck } from './helpers/cli.ts';

const node = process.execPath;
const only = { checks: ['write-error'] };
const linux = hasDevFull();

const NODE_TRACE = [
    "node:events:497\n      throw er; // Unhandled 'error' event",
    'Error: ENOSPC: no space left on device, write',
    '    at writeSync (node:fs:916:3)',
    '    at main (/app/cli.js:3:17)',
].join('\n');

const result = (over: Partial<RunResult> = {}): RunResult => ({
    stdoutBytes: 6,
    stdout: Buffer.from('hello\n'),
    stderr: '',
    timedOut: false,
    exitCode: 0,
    signal: null,
    durationMs: 50,
    ...over,
});

describe('write-error judge', () => {
    it('warns when the program exits 0 though nothing was written', () => {
        const j = judge(result(), result());
        expect(j.verdict).toBe('warn');
        expect(j.reason).toMatch(/exited 0/);
    });

    it('warns on a stack trace and quotes the error and the first own frame', () => {
        const j = judge(result(), result({ exitCode: 1, stderr: NODE_TRACE }));
        expect(j.verdict).toBe('warn');
        expect(j.evidence).toBe(
            'Error: ENOSPC: no space left on device, write (at /app/cli.js:3:17)'
        );
    });

    it('passes a program that reports the error and exits non-zero', () => {
        const stderr = 'ls: write error: No space left on device\n';
        const j = judge(result(), result({ exitCode: 2, stderr }));
        expect(j).toEqual({
            verdict: 'pass',
            reason: 'reported the failed write (exit 2)',
            evidence: 'ls: write error: No space left on device',
        });
    });

    it('passes a program stopped by a signal', () => {
        const j = judge(result(), result({ exitCode: null, signal: 'SIGABRT' }));
        expect(j.verdict).toBe('pass');
        expect(j.reason).toContain('SIGABRT');
    });

    it('does not count a stack trace the normal run printed too', () => {
        const base = result({ exitCode: 1, stderr: NODE_TRACE });
        expect(judge(base, result({ exitCode: 1, stderr: NODE_TRACE })).verdict).toBe('pass');
    });

    it('warns when it hangs after a failed write', () => {
        expect(judge(result(), result({ timedOut: true, exitCode: null })).verdict).toBe('warn');
    });

    it('skips without /dev/full, or when nothing went to stdout', () => {
        expect(judge(result(), undefined)).toEqual({
            verdict: 'skip',
            reason: 'no /dev/full on this system (it needs Linux)',
        });
        expect(judge(result({ stdoutBytes: 0 }), undefined).verdict).toBe('skip');
    });

    it('reports a program that could not start as an error', () => {
        expect(judge(result({ spawnError: 'spawn nope ENOENT' }), undefined).verdict).toBe('error');
    });

    describe('a program that keeps running', () => {
        const base = result({ timedOut: true, exitCode: null, durationMs: 1500 });

        it('passes when it keeps running', () => {
            expect(judge(base, result({ timedOut: true, exitCode: null })).verdict).toBe('pass');
        });

        it('warns when it crashes with a stack trace', () => {
            expect(judge(base, result({ exitCode: 1, stderr: NODE_TRACE })).verdict).toBe('warn');
        });

        it('warns when it exits 0', () => {
            expect(judge(base, result()).verdict).toBe('warn');
        });

        it('passes when it stops with a failure code', () => {
            expect(judge(base, result({ exitCode: 1, stderr: 'disk full\n' })).verdict).toBe(
                'pass'
            );
        });
    });
});

describe.runIf(linux)('write-error on Linux', () => {
    it('warns on console.log, which drops the failed write and exits 0', async () => {
        const { status, report } = await probeJson([node, fixture('clean')], only);
        expect(status).toBe(0);
        expect(first(report).verdict).toBe('warn');
        expect(first(report).details['full']).toMatchObject({ exitCode: 0, timedOut: false });
    });

    it('warns on a raw process.stdout.write, which crashes with a stack trace', async () => {
        const { status, report } = await probeJson([node, fixture('crash')], only);
        expect(status).toBe(0);
        expect(first(report).verdict).toBe('warn');
        expect(first(report).evidence).toMatch(/ENOSPC/);
    });

    it('warns on an EPIPE handler that exits 0, right for a closed pipe but not here', async () => {
        const { report } = await probeJson([node, fixture('handled')], only);
        expect(first(report).verdict).toBe('warn');
    });

    it('passes a program that reports the error and exits 1', async () => {
        const { report } = await probeJson([node, fixture('write-error/reports')], only);
        expect(first(report).verdict).toBe('pass');
        expect(first(report).evidence).toContain('cannot write output');
    });

    it('warns on a program that hangs after a failed write', async () => {
        const { report } = await probeJson([node, fixture('write-error/hangs')], {
            ...only,
            timeout: 1500,
        });
        expect(first(report).verdict).toBe('warn');
        expect(first(report).reason).toMatch(/hung/);
    });

    it.each([
        ['printf', 'hi\\n'],
        ['ls', '/'],
    ])('passes %s, which reports the error and exits non-zero', async (...command) => {
        const { report } = await probeJson(command, only);
        expect(first(report).verdict).toBe('pass');
    });

    it('passes a server that keeps running, and warns on one that crashes', async () => {
        const opts = { ...only, timeout: 1500 };
        const quiet = await probeJson([node, fixture('long-running/quiet-server')], opts);
        expect(first(quiet.report).verdict).toBe('pass');
        const logger = await probeJson([node, fixture('long-running/logger')], opts);
        expect(first(logger.report).verdict).toBe('warn');
    });

    it('passes cliprobe itself', async () => {
        const { report } = await probeJson([node, BIN, '--help'], only);
        expect(first(report).verdict).toBe('pass');
    });
});

describe.skipIf(linux)('write-error without /dev/full', () => {
    it('skips with the reason and no second run', async () => {
        const { status, report } = await probeJson([node, fixture('clean')], only);
        expect(status).toBe(0);
        expect(first(report).verdict).toBe('skip');
        expect(first(report).reason).toContain('/dev/full');
        expect(first(report).details['full']).toBeNull();
    });
});

it('skips a program that writes nothing to stdout, on every platform', async () => {
    const [r] = await runCheck('write-error', [node, fixture('silent')]);
    expect(r?.verdict).toBe('skip');
    expect(r?.reason).toContain('wrote nothing');
});
