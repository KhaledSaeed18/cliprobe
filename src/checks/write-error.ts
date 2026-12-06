import { crashEvidence, noteFailedExit, TRACE_RE } from '../core/evidence.ts';
import {
    LONG_RUN_WINDOW_MS,
    markLongRunning,
    probeTimeout,
    stillRunning,
} from '../core/long-running.ts';
import { hasDevFull, run, type RunResult } from '../core/run.ts';
import type { Check, Context, Judgement, Result, SignalName } from '../core/types.ts';

export interface WriteErrorResult extends Result {
    baseline: { exitCode: number | null; signal: SignalName | null; stdoutBytes: number };
    /** The run with stdout on /dev/full; null when it didn't run. */
    full: {
        exitCode: number | null;
        signal: SignalName | null;
        timedOut: boolean;
        stderr: string;
    } | null;
}

/** A stack trace that only the failed writes brought out. */
const newTrace = (base: RunResult, full: RunResult): boolean =>
    TRACE_RE.test(full.stderr) && !TRACE_RE.test(base.stderr);

/** The first line it printed to stderr, as evidence of how it reported the error. */
const stderrLine = (r: RunResult): Partial<Judgement> => {
    const message = crashEvidence(r.stderr);
    return message ? { evidence: message } : {};
};

const EXITED_ZERO =
    'exited 0 though every write to stdout failed (no space left on device), so `> file` on a full disk looks like success';

/** For a program that keeps running: only how it ends, if it ends, is judged. */
export function judgeLongRunning(base: RunResult, full: RunResult): Judgement {
    if (full.timedOut) {
        return {
            verdict: 'pass',
            reason: `${stillRunning(base.durationMs)}; with stdout on a full disk it kept running`,
        };
    }
    if (newTrace(base, full)) {
        return {
            verdict: 'warn',
            reason: 'crashed with a stack trace when a write to stdout failed',
            evidence: crashEvidence(full.stderr),
        };
    }
    if (full.exitCode === 0) return { verdict: 'warn', reason: EXITED_ZERO };
    return {
        verdict: 'pass',
        reason: `stopped when a write to stdout failed (${exitText(full)})`,
        ...stderrLine(full),
    };
}

const exitText = (r: RunResult): string =>
    r.signal ? `stopped by ${r.signal}` : `exit ${r.exitCode}`;

/**
 * Compares a normal run with a run whose stdout is /dev/full, where every write
 * fails with ENOSPC. A careful program says so and exits non-zero, as GNU
 * coreutils, git and Python do. Warn-only until a census shows no false warns.
 */
export function judge(base: RunResult, full: RunResult | undefined): Judgement {
    if (base.spawnError) return { verdict: 'error', reason: `could not start: ${base.spawnError}` };
    if (base.stdoutBytes === 0) {
        return noteFailedExit(
            {
                verdict: 'skip',
                reason: base.timedOut
                    ? `${stillRunning(base.durationMs)} without writing to stdout, so a failed write never happened`
                    : 'wrote nothing to stdout, so a failed write never happens',
            },
            base
        );
    }
    if (!full) {
        return {
            verdict: 'skip',
            reason: 'no /dev/full on this system (it needs Linux)',
        };
    }
    if (base.timedOut) return judgeLongRunning(base, full);
    if (full.timedOut) {
        return {
            verdict: 'warn',
            reason: 'hung when a write to stdout failed',
            ...stderrLine(full),
        };
    }
    if (newTrace(base, full)) {
        return {
            verdict: 'warn',
            reason: `crashed with a stack trace when a write to stdout failed (${exitText(full)})`,
            evidence: crashEvidence(full.stderr),
        };
    }
    if (full.exitCode === 0) return { verdict: 'warn', reason: EXITED_ZERO };
    return {
        verdict: 'pass',
        reason: `reported the failed write (${exitText(full)})`,
        ...stderrLine(full),
    };
}

export async function writeError(
    command: string,
    args: readonly string[],
    ctx: Context
): Promise<WriteErrorResult> {
    const base = await run(command, args, { timeout: probeTimeout(ctx, command, args) });
    if (base.timedOut) markLongRunning(ctx, command, args);
    const needed = !base.spawnError && base.stdoutBytes > 0 && hasDevFull();
    const full = needed
        ? await run(command, args, {
              fullStdout: true,
              timeout: base.timedOut ? Math.min(ctx.timeout, LONG_RUN_WINDOW_MS) : ctx.timeout,
          })
        : undefined;
    return {
        check: 'write-error',
        invocation: [command, ...args],
        ...judge(base, full),
        baseline: { exitCode: base.exitCode, signal: base.signal, stdoutBytes: base.stdoutBytes },
        full: full
            ? {
                  exitCode: full.exitCode,
                  signal: full.signal,
                  timedOut: full.timedOut,
                  stderr: full.stderr.slice(-2000),
              }
            : null,
    };
}

export const writeErrorCheck: Check = {
    name: 'write-error',
    kind: 'check',
    summary: 'exits 0 or crashes when writing stdout fails (a full disk)',
    async run(target, ctx) {
        const results: Result[] = [];
        for (const { args } of target.probes) {
            results.push(await writeError(target.command, args, ctx));
        }
        return results;
    },
};
