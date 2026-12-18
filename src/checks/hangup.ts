import { noteFailedExit } from '../core/evidence.ts';
import { runPty, type PtyResult } from '../core/pty.ts';
import type { Check, Judgement, Result } from '../core/types.ts';
import { cannotRunInTerminal, withExecFailure } from './restore.ts';
import { describeLeftovers } from './sigterm.ts';

/** How long the program runs before its terminal closes. */
export const HANGUP_DELAY_MS = 1000;
/** How long it, and what it started, get to end once the terminal is gone. */
export const HANGUP_GRACE_MS = 3000;

export interface HangupResult extends Result {
    /** Milliseconds after start that the terminal closed; null if the program had already exited. */
    closedAfterMs: number | null;
    /** Whether the program itself was still running 3 s later; null if the terminal was not closed. */
    survived: boolean | null;
    /** Command lines of the other processes it started that were still running then. */
    leftRunning: string[];
}

export function judgeHangup(r: PtyResult): Judgement {
    if (r.spawnError) return { verdict: 'error', reason: `could not start: ${r.spawnError}` };
    if (r.closedMs === undefined) {
        return noteFailedExit(
            {
                verdict: 'skip',
                reason: `finished before its terminal closed at ${HANGUP_DELAY_MS} ms; probe a command that keeps running`,
            },
            { exitCode: r.exitCode, stderr: r.output }
        );
    }
    if (r.survived) {
        return {
            verdict: 'warn',
            reason: `still running ${HANGUP_GRACE_MS / 1000} s after its terminal closed, where nobody can see or stop it (right only for a daemon)`,
        };
    }
    if (r.leftRunning.length > 0) {
        const { count, evidence } = describeLeftovers(r.leftRunning);
        return {
            verdict: 'warn',
            reason: `ended when its terminal closed but left ${count} running`,
            evidence,
        };
    }
    return { verdict: 'pass', reason: 'ended when its terminal closed and left nothing running' };
}

export async function hangup(command: string, args: readonly string[]): Promise<HangupResult> {
    // A real terminal, really closed: SIGHUP alone would blame programs that handle it and
    // end anyway, as stdin has ended or, on Linux, as writing to the terminal fails (nodemon).
    const r = withExecFailure(
        await runPty(command, args, {
            timeout: HANGUP_DELAY_MS + HANGUP_GRACE_MS,
            hangup: { afterMs: HANGUP_DELAY_MS, graceMs: HANGUP_GRACE_MS },
        }),
        command
    );
    return {
        check: 'hangup',
        invocation: [command, ...args],
        ...judgeHangup(r),
        closedAfterMs: r.closedMs ?? null,
        survived: r.survived ?? null,
        leftRunning: r.leftRunning.map((m) => m.command),
    };
}

export const hangupCheck: Check = {
    name: 'hangup',
    kind: 'check',
    summary: 'keeps running, or leaves processes running, after its terminal closes',
    async run(target) {
        const notRun = (args: readonly string[], judgement: Judgement): HangupResult => ({
            check: 'hangup',
            invocation: [target.command, ...args],
            ...judgement,
            closedAfterMs: null,
            survived: null,
            leftRunning: [],
        });
        const own = target.probes.filter((p) => p.own);
        if (own.length === 0) {
            // --version and --help finish at once; one line says so instead of two skips.
            const reason =
                'needs a probe that keeps running, such as a watch or serve command (--probe), or --bare';
            return [notRun(target.programArgs ?? [], { verdict: 'skip', reason })];
        }
        const problem = cannotRunInTerminal(target.command);
        const results: Result[] = [];
        for (const { args } of own) {
            results.push(problem ? notRun(args, problem) : await hangup(target.command, args));
        }
        return results;
    },
};
