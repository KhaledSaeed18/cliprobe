import { noteFailedExit } from '../core/evidence.ts';
import { HOSTILE_NAMES, type HostileName, PLAIN_NAME } from '../core/fixture.ts';
import { ptySupport, runPty, type PtyResult } from '../core/pty.ts';
import { markLongRunning, probeTimeout } from '../core/long-running.ts';
import { run, type RunResult } from '../core/run.ts';
import type { Check, Context, Judgement, Result } from '../core/types.ts';

const ENV = { TERM: 'xterm-256color', CI: undefined } as const;

/** What the runs saw. Runs after the verdict was settled are left out. */
export interface ControlCharsRuns {
    /** False when no argument held {fixture}, so there were no hostile names to print. */
    usesFixture: boolean;
    pipe?: RunResult;
    tty?: PtyResult;
    noPty?: string;
}

export interface ControlCharsResult extends Result {
    /** Kinds of hostile names that reached the terminal unescaped. */
    terminalRaw: string[];
    /** Kinds that reached a pipe unescaped. Normal for ls and find, so not judged. */
    pipeRaw: string[];
}

/** The hostile names whose dangerous part appears in the output unescaped. */
export function rawNames(output: string): HostileName[] {
    return HOSTILE_NAMES.filter((h) => output.includes(h.marker));
}

const listLabels = (names: readonly HostileName[]): string => {
    const labels = names.map((h) => h.label);
    return labels.length <= 1
        ? (labels[0] ?? '')
        : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1) ?? ''}`;
};

const evidenceFor = (names: readonly HostileName[]): string =>
    `file names printed raw: ${names.map((h) => h.name).join(', ')}`;

export function judgeControlChars(runs: ControlCharsRuns): Judgement {
    if (!runs.usesFixture) {
        return {
            verdict: 'skip',
            reason: 'no {fixture} in the arguments; add a probe that takes a path, e.g. --probe "ls {fixture}"',
        };
    }
    const { pipe, tty } = runs;
    if (pipe?.spawnError) {
        return { verdict: 'error', reason: `could not start: ${pipe.spawnError}` };
    }
    if (!tty) {
        return { verdict: 'skip', reason: `no terminal to check with (${runs.noPty ?? 'no PTY'})` };
    }
    // A program still running at the timeout (a watcher, a prompt) is judged on what
    // reached the terminal by then.
    if (tty.timedOut && !tty.output.includes(PLAIN_NAME)) {
        return {
            verdict: 'skip',
            reason: 'still running in a terminal at the timeout, and had not printed the file names in {fixture}',
        };
    }
    if (!tty.output.includes(PLAIN_NAME)) {
        const skip: Judgement = {
            verdict: 'skip',
            reason: 'did not print the file names in {fixture}, so there was nothing to escape',
        };
        return pipe ? noteFailedExit(skip, pipe) : skip;
    }
    const raw = rawNames(tty.output);
    const failing = raw.filter((h) => h.severity === 'fail');
    if (failing.length) {
        return {
            verdict: 'fail',
            reason: `sent ${failing.length > 1 ? 'escape sequences' : 'an escape sequence'} from file names to the terminal unescaped`,
            evidence: evidenceFor(failing),
        };
    }
    const warning = raw.filter((h) => h.severity === 'warn');
    if (warning.length) {
        return {
            verdict: 'warn',
            reason: `printed ${listLabels(warning)} from file names unescaped, which can hide or forge output`,
            evidence: evidenceFor(warning),
        };
    }
    const noted = raw.filter((h) => h.severity === 'note');
    const note = noted.length ? `; printed ${listLabels(noted)} as is` : '';
    return { verdict: 'pass', reason: `escaped control characters in file names${note}` };
}

async function controlCharsRuns(
    command: string,
    args: readonly string[],
    fixtureDir: string | undefined,
    ctx: Context
): Promise<ControlCharsRuns> {
    const usesFixture = fixtureDir !== undefined && args.some((a) => a.includes(fixtureDir));
    if (!usesFixture) return { usesFixture };
    // The pipe run is only recorded (pipeRaw), so a short look is enough once it is known to keep running.
    const pipe = await run(command, args, { timeout: probeTimeout(ctx, command, args), env: ENV });
    if (pipe.spawnError) return { usesFixture, pipe };
    if (pipe.timedOut) markLongRunning(ctx, command, args);
    const support = ptySupport();
    if (!support.ok) return { usesFixture, pipe, noPty: support.reason };
    // Judged under a terminal: that is where an escape sequence takes effect. Into a
    // pipe, printing names exactly is what ls and find are meant to do.
    const tty = await runPty(command, args, {
        timeout: probeTimeout(ctx, command, args),
        env: ENV,
    });
    return { usesFixture, pipe, tty };
}

const kinds = (output: string | undefined): string[] =>
    output === undefined ? [] : rawNames(output).map((h) => h.kind);

export async function controlChars(
    command: string,
    args: readonly string[],
    fixtureDir: string | undefined,
    ctx: Context
): Promise<ControlCharsResult> {
    const runs = await controlCharsRuns(command, args, fixtureDir, ctx);
    const pipeOutput = runs.pipe && runs.pipe.stdout.toString('utf8') + runs.pipe.stderr;
    return {
        check: 'control-chars',
        invocation: [command, ...args],
        ...judgeControlChars(runs),
        terminalRaw: kinds(runs.tty?.output),
        pipeRaw: kinds(pipeOutput),
    };
}

export const controlCharsCheck: Check = {
    name: 'control-chars',
    kind: 'check',
    summary: 'prints control characters from file names raw to the terminal',
    async run(target, ctx) {
        if (target.fixtureDir === undefined) {
            // Nothing to plant, so nothing to run. As in ctrl-c and sigterm, each probe
            // the user named gets its own skip, and the defaults one line for the command.
            const own = target.probes.filter((p) => p.own);
            const invocations = own.length
                ? own.map((p) => [target.command, ...p.args])
                : [[target.command, ...(target.programArgs ?? [])]];
            return invocations.map((invocation): ControlCharsResult => ({
                check: 'control-chars',
                invocation,
                ...judgeControlChars({ usesFixture: false }),
                terminalRaw: [],
                pipeRaw: [],
            }));
        }
        // Only the probes with {fixture} in them list the hostile names.
        const dir = target.fixtureDir;
        const results: Result[] = [];
        for (const { args } of target.probes.filter((p) => p.args.some((a) => a.includes(dir)))) {
            results.push(await controlChars(target.command, args, dir, ctx));
        }
        return results;
    },
};
