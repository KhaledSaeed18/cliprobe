import { noteFailedExit } from '../core/evidence.ts';
import { markLongRunning, probeTimeout, stillRunning } from '../core/long-running.ts';
import { PIPE_CAPACITY, run, type RunResult } from '../core/run.ts';
import type { Check, Context, Judgement, Result, SignalName } from '../core/types.ts';

export interface SlowPipeResult extends Result {
    /** The run with stdout in a file, where no write waits: all of the output. */
    baseline: { exitCode: number | null; signal: SignalName | null; stdoutBytes: number };
    /** The run with stdout in a pipe that was read late; null when it didn't run. */
    slow: {
        exitCode: number | null;
        signal: SignalName | null;
        timedOut: boolean;
        stdoutBytes: number;
    } | null;
}

/** Whether what arrived through the pipe is the start of what the file got. */
const isPrefix = (file: RunResult, slow: RunResult): boolean =>
    file.stdout.subarray(0, slow.stdout.length).equals(slow.stdout);

/**
 * Whether a second run into a file wrote what the first did: output that
 * changes from run to run can be shorter in the pipe for that reason alone.
 */
const sameOutput = (a: RunResult, b: RunResult): boolean =>
    a.stdoutBytes === b.stdoutBytes && a.stdout.equals(b.stdout);

/**
 * Compares a run whose stdout is a file, where every write completes at once,
 * with a run whose stdout is a pipe that nobody reads until the program exits
 * (or half a second passes). A program that exits while output is still waiting
 * for the pipe loses it: in Node.js, `process.exit()` after a large
 * `console.log` or `process.stdout.write`. A shorter output only counts when
 * `again`, another run into a file, wrote the same as the first. Warn-only:
 * new in 1.11. Tried 2026-12-06 on 15 real commands with large output: 12
 * passed, 3 warned (he, jsesc, cssesc), each reproduced with a shell pipe.
 */
export function judge(file: RunResult, slow: RunResult | undefined, again?: RunResult): Judgement {
    if (file.spawnError) return { verdict: 'error', reason: `could not start: ${file.spawnError}` };
    if (file.timedOut) {
        return {
            verdict: 'skip',
            reason: `${stillRunning(file.durationMs)}, so it has no last output to lose`,
        };
    }
    if (file.overflowed) {
        return {
            verdict: 'skip',
            reason: 'wrote more than 64 MiB to stdout, more than this check compares',
        };
    }
    if (!slow) {
        return noteFailedExit(
            {
                verdict: 'skip',
                reason:
                    file.stdoutBytes === 0
                        ? 'wrote nothing to stdout, so there is no output to lose'
                        : `wrote ${file.stdoutBytes} bytes to stdout, which a pipe holds whole (64 KiB), so none can be lost`,
            },
            file
        );
    }
    if (slow.timedOut) {
        return { verdict: 'warn', reason: 'hung when its stdout pipe was read slowly' };
    }
    if (slow.stdoutBytes === file.stdoutBytes) {
        return {
            verdict: 'pass',
            reason: `all ${file.stdoutBytes} bytes of stdout arrived through a slowly read pipe`,
        };
    }
    if (
        slow.stdoutBytes < file.stdoutBytes &&
        isPrefix(file, slow) &&
        again &&
        sameOutput(file, again)
    ) {
        return {
            verdict: 'warn',
            reason: `lost the end of its output when its stdout pipe was read slowly, and exited ${slow.exitCode ?? slow.signal}`,
            evidence: `stdout stopped at byte ${slow.stdoutBytes} of ${file.stdoutBytes}`,
        };
    }
    return {
        verdict: 'skip',
        reason: `its output differs from run to run (${file.stdoutBytes} and ${slow.stdoutBytes} bytes), so the runs can't be compared`,
    };
}

export async function slowPipe(
    command: string,
    args: readonly string[],
    ctx: Context
): Promise<SlowPipeResult> {
    const file = await run(command, args, {
        fileStdout: true,
        timeout: probeTimeout(ctx, command, args),
    });
    if (file.timedOut) markLongRunning(ctx, command, args);
    const needed =
        !file.spawnError && !file.timedOut && !file.overflowed && file.stdoutBytes > PIPE_CAPACITY;
    const slow = needed
        ? await run(command, args, { slowStdout: true, timeout: ctx.timeout })
        : undefined;
    // Less arrived: before saying it was lost, see that the program writes the same twice.
    const again =
        slow && !slow.timedOut && slow.stdoutBytes < file.stdoutBytes && isPrefix(file, slow)
            ? await run(command, args, { fileStdout: true, timeout: ctx.timeout })
            : undefined;
    return {
        check: 'slow-pipe',
        invocation: [command, ...args],
        ...judge(file, slow, again),
        baseline: { exitCode: file.exitCode, signal: file.signal, stdoutBytes: file.stdoutBytes },
        slow: slow
            ? {
                  exitCode: slow.exitCode,
                  signal: slow.signal,
                  timedOut: slow.timedOut,
                  stdoutBytes: slow.stdoutBytes,
              }
            : null,
    };
}

export const slowPipeCheck: Check = {
    name: 'slow-pipe',
    kind: 'check',
    summary: 'loses the end of its output when its pipe is read slowly (| less)',
    async run(target, ctx) {
        const results: Result[] = [];
        for (const { args } of target.probes) {
            results.push(await slowPipe(target.command, args, ctx));
        }
        return results;
    },
};
