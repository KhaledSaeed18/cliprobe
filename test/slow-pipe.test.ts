import { describe, expect, it } from 'vitest';
import { judge } from '../src/checks/slow-pipe.ts';
import { FILE_STDOUT_CAP, PIPE_CAPACITY, run, type RunResult } from '../src/core/run.ts';
import { BIN, cliprobe, first, fixture, probeJson, runCheck } from './helpers/cli.ts';

const node = process.execPath;
const only = { checks: ['slow-pipe'] };
const BIG = 300_000;

const result = (over: Partial<RunResult> = {}): RunResult => ({
    stdoutBytes: BIG,
    stdout: Buffer.alloc(BIG, 'x'),
    stderr: '',
    timedOut: false,
    exitCode: 0,
    signal: null,
    durationMs: 50,
    ...over,
});
const cut = (bytes: number, over: Partial<RunResult> = {}): RunResult =>
    result({ stdoutBytes: bytes, stdout: Buffer.alloc(bytes, 'x'), ...over });

describe('slow-pipe judge', () => {
    it('warns when the pipe got only the start of the output', () => {
        expect(judge(result(), cut(PIPE_CAPACITY), result())).toEqual({
            verdict: 'warn',
            reason: 'lost the end of its output when its stdout pipe was read slowly, and exited 0',
            evidence: 'stdout stopped at byte 65536 of 300000',
        });
    });

    it('names the signal of a program that was killed', () => {
        const killed = cut(PIPE_CAPACITY, { exitCode: null, signal: 'SIGPIPE' });
        const j = judge(result(), killed, result());
        expect(j.reason).toContain('exited SIGPIPE');
    });

    it('passes when every byte arrived', () => {
        expect(judge(result(), result())).toEqual({
            verdict: 'pass',
            reason: 'all 300000 bytes of stdout arrived through a slowly read pipe',
        });
    });

    it('skips a shorter output when a second run into a file differs from the first', () => {
        expect(judge(result(), cut(PIPE_CAPACITY), cut(BIG - 20)).verdict).toBe('skip');
        expect(
            judge(result(), cut(PIPE_CAPACITY), cut(BIG, { stdout: Buffer.alloc(BIG, 'y') }))
                .verdict
        ).toBe('skip');
        expect(judge(result(), cut(PIPE_CAPACITY)).verdict).toBe('skip');
    });

    it('skips output that differs between the runs instead of guessing', () => {
        const other = result({ stdoutBytes: 70_000, stdout: Buffer.alloc(70_000, 'y') });
        expect(judge(result(), other).verdict).toBe('skip');
        expect(judge(result(), cut(BIG + 10)).verdict).toBe('skip');
        expect(judge(result(), cut(BIG + 10)).reason).toContain('300000 and 300010 bytes');
    });

    it('warns when it hangs with a slow reader', () => {
        const j = judge(result(), cut(0, { timedOut: true, exitCode: null }));
        expect(j).toEqual({ verdict: 'warn', reason: 'hung when its stdout pipe was read slowly' });
    });

    it('skips without a second run: no output, or less than a pipe holds', () => {
        expect(judge(cut(0), undefined).reason).toBe(
            'wrote nothing to stdout, so there is no output to lose'
        );
        expect(judge(cut(1500), undefined)).toEqual({
            verdict: 'skip',
            reason: 'wrote 1500 bytes to stdout, which a pipe holds whole (64 KiB), so none can be lost',
        });
    });

    it('says so when a probe that printed nothing failed', () => {
        const j = judge(cut(0, { exitCode: 2, stderr: 'error: unknown command\n' }), undefined);
        expect(j.reason).toContain('it exited 2');
        expect(j.evidence).toBe('stderr: error: unknown command');
    });

    it('skips a program that keeps running or never stops writing', () => {
        const running = judge(
            result({ timedOut: true, exitCode: null, durationMs: 1500 }),
            undefined
        );
        expect(running).toEqual({
            verdict: 'skip',
            reason: 'still running after 2 s, so it has no last output to lose',
        });
        expect(judge(result({ overflowed: true, exitCode: null }), undefined).reason).toContain(
            'more than 64 MiB'
        );
    });

    it('reports a program that could not start as an error', () => {
        expect(judge(result({ spawnError: 'spawn nope ENOENT' }), undefined).verdict).toBe('error');
    });
});

describe('slow-pipe', () => {
    it('warns on process.exit() after a large write, with the byte where output stopped', async () => {
        const { status, report } = await probeJson([node, fixture('slow-pipe/exits')], only);
        // A warning does not fail the run.
        expect(status).toBe(0);
        const r = first(report);
        expect(r.verdict).toBe('warn');
        // A FIFO holds 64 KiB on Linux, as a shell's pipe does, and 8 KiB on macOS.
        const held = process.platform === 'linux' ? PIPE_CAPACITY : 8192;
        expect(r.evidence).toBe(`stdout stopped at byte ${held} of 300000`);
        expect(r.details['baseline']).toMatchObject({ exitCode: 0, stdoutBytes: 300_000 });
        expect(r.details['slow']).toEqual({
            exitCode: 0,
            signal: null,
            timedOut: false,
            stdoutBytes: held,
        });
    });

    it.each(['drains', 'waits'])('passes the fix in %s.mjs', async (name) => {
        const { report } = await probeJson([node, fixture(`slow-pipe/${name}`)], only);
        expect(first(report).verdict).toBe('pass');
        expect(first(report).reason).toContain('all 300000 bytes');
    });

    it('skips output a pipe holds whole, without the second run', async () => {
        const { report } = await probeJson([node, fixture('slow-pipe/small')], only);
        expect(first(report).verdict).toBe('skip');
        expect(first(report).reason).toContain('1500 bytes');
        expect(first(report).details['slow']).toBeNull();
    });

    it('skips a program whose output changes from run to run', async () => {
        const { report } = await probeJson([node, fixture('slow-pipe/varies')], only);
        expect(first(report).verdict).toBe('skip');
        expect(first(report).reason).toContain('differs from run to run');
    });

    it('fails under --strict, as every warning does', async () => {
        const r = await cliprobe([
            '--strict',
            '--check',
            'slow-pipe',
            '--',
            node,
            fixture('slow-pipe/exits'),
        ]);
        expect(r.status).toBe(1);
    });

    it.each([
        ['seq', '1', '20000'],
        ['sh', '-c', 'yes | head -n 40000'],
    ])('passes %s %s %s, which write all of it', async (...command) => {
        const { report } = await probeJson(command, only);
        expect(first(report).verdict).toBe('pass');
    });

    it('stops a program that never stops writing, and skips it', async () => {
        const { report } = await probeJson(['yes', 'output'], only);
        expect(first(report).verdict).toBe('skip');
        expect(first(report).reason).toContain('more than 64 MiB');
    });

    it('skips a server that keeps running', async () => {
        const { report } = await probeJson([node, fixture('long-running/logger')], {
            ...only,
            timeout: 1500,
        });
        expect(first(report).verdict).toBe('skip');
        expect(first(report).reason).toContain('still running');
    });

    it('skips cliprobe itself, whose help is short', async () => {
        const { report } = await probeJson([node, BIN, '--help'], only);
        expect(first(report).verdict).toBe('skip');
    });

    it('reports a command that can not start as an error', async () => {
        const [r] = await runCheck('slow-pipe', ['cliprobe-no-such-command']);
        expect(r?.verdict).toBe('error');
    });
});

describe('run() with stdout in a file or a slow pipe', () => {
    const opts = { timeout: 10_000 };

    it('reads all of the output back from the file, and keeps the first 1 MiB', async () => {
        const r = await run('seq', ['1', '200000'], { ...opts, fileStdout: true });
        expect(r.stdoutBytes).toBe(1_288_895);
        expect(r.stdout.length).toBe(1024 * 1024);
        expect(r.stdout.subarray(0, 4).toString()).toBe('1\n2\n');
        expect(r.overflowed).toBeUndefined();
    });

    it('kills a program that passes the cap on the file', async () => {
        const r = await run('yes', [], { ...opts, fileStdout: true });
        expect(r.overflowed).toBe(true);
        expect(r.timedOut).toBe(false);
        expect(r.stdoutBytes).toBeGreaterThan(FILE_STDOUT_CAP);
    });

    it('counts as over the cap a fast program that passed it and exited on its own', async () => {
        const size = String(FILE_STDOUT_CAP + 1);
        const r = await run('head', ['-c', size, '/dev/zero'], { ...opts, fileStdout: true });
        expect(r.overflowed).toBe(true);
    });

    it('gets everything a blocking writer sends through the slow pipe', async () => {
        const r = await run('seq', ['1', '200000'], { ...opts, slowStdout: true });
        expect(r.stdoutBytes).toBe(1_288_895);
        expect(r.exitCode).toBe(0);
    });

    it('gets what a program wrote before it exited, though nothing read it then', async () => {
        const r = await run('printf', ['hello'], { ...opts, slowStdout: true });
        expect(r.stdout.toString()).toBe('hello');
    });

    it('reports a command that can not start', async () => {
        const r = await run('cliprobe-no-such-command', [], { ...opts, slowStdout: true });
        expect(r.spawnError).toBeDefined();
    });
});
