import { CHECKS } from '../checks/index.ts';
import { shellJoin } from '../core/quote.ts';
import type { Probe, Result } from '../core/types.ts';
import type { Accept, Config } from './config.ts';
import { UsageError } from './errors.ts';

/** How long a probe may run when neither --timeout nor a config says. */
export const DEFAULT_TIMEOUT_MS = 15000;

/** The arguments given after the command, the empty --bare probe, or the default --version and --help. */
export function mainProbe(opts: { bare: boolean; args: readonly string[] }): string[][] {
    if (opts.bare) return [[]];
    return opts.args.length ? [[...opts.args]] : [['--version'], ['--help']];
}

/** What the command line gives a run: every field of the parsed options a plan reads. */
export interface PlanOptions {
    command: string | undefined;
    args: string[];
    bare: boolean;
    probes: string[][];
    checks: string[];
    skip: string[];
    strict: boolean;
    timeout: number;
    timeoutGiven: boolean;
}

/** No command line at all: what probe() passes, so the config alone decides. */
export const NO_OPTIONS: PlanOptions = {
    command: undefined,
    args: [],
    bare: false,
    probes: [],
    checks: [],
    skip: [],
    strict: false,
    timeout: DEFAULT_TIMEOUT_MS,
    timeoutGiven: false,
};

/** One run of cliprobe, settled from the command line, a config file, or the options of probe(). */
export interface Plan {
    command: string;
    /** Arguments that belong to the program and start every probe; from a config's `command`. */
    programArgs: string[];
    /** The probes, without `programArgs` and with {fixture} still in place. */
    probes: Probe[];
    checks: string[];
    skip: string[];
    strict: boolean;
    timeout: number;
    accept: Accept[];
    /** The config file the plan came from, for messages. */
    configPath?: string;
}

const same = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((word, i) => word === b[i]);

const shown = (args: readonly string[]): string =>
    args.length ? `"${shellJoin(args)}"` : 'the bare command';

/** The plan for a command given on the command line; null when there is none. */
export function planFromArgs(opts: PlanOptions): Plan | null {
    if (opts.command === undefined) return null;
    const own = opts.bare || opts.args.length > 0;
    return {
        command: opts.command,
        programArgs: [],
        probes: [
            ...mainProbe(opts).map((args) => ({ args, own, ...(opts.bare ? { bare: true } : {}) })),
            ...opts.probes.map((args) => ({ args, own: true })),
        ],
        checks: opts.checks,
        skip: opts.skip,
        strict: opts.strict,
        timeout: opts.timeout,
        accept: [],
    };
}

/**
 * The plan for a config file. The command line adds to it: its probes and skips
 * join the file's, --bare and --strict switch on what the file left off, and
 * --check and --timeout replace the file's.
 */
export function planFromConfig(
    config: Config,
    path: string,
    opts: PlanOptions = NO_OPTIONS
): Plan {
    const bad = (message: string): UsageError => new UsageError(`${path}: ${message}`);
    const [command = '', ...programArgs] = config.command;
    const bare = opts.bare || config.bare;
    const main = bare || config.defaultProbes ? mainProbe({ bare, args: [] }) : [];
    const probes: Probe[] = main.map((args) => ({ args, own: bare, ...(bare ? { bare } : {}) }));
    for (const args of [...config.probes, ...opts.probes]) {
        if (probes.some((p) => same(p.args, args))) {
            throw bad(`the probe ${shown(args)} is given twice, or already runs`);
        }
        probes.push({ args, own: true });
    }
    if (probes.length === 0) {
        throw bad('nothing to probe: "defaultProbes" is false and "probes" is empty');
    }
    const known = new Set(CHECKS.map((c) => c.name));
    for (const { check, probe } of config.accept) {
        if (!known.has(check)) {
            throw bad(
                `"accept" names an unknown check "${check}" (available: ${[...known].join(', ')})`
            );
        }
        if (probe !== undefined && !probes.some((p) => same(p.args, probe))) {
            const running = probes.map((p) => shown(p.args)).join(', ');
            throw bad(
                `"accept" names ${shown(probe)}, which isn't a probe of this run (${running})`
            );
        }
    }
    return {
        command,
        programArgs,
        probes,
        checks: opts.checks.length ? opts.checks : config.checks,
        skip: [...new Set([...config.skip, ...opts.skip])],
        strict: opts.strict || config.strict,
        timeout: opts.timeoutGiven ? opts.timeout : (config.timeout ?? DEFAULT_TIMEOUT_MS),
        accept: config.accept,
        configPath: path,
    };
}

/** Whether an accepted finding is this result: the same check and, when it names one, the same probe. */
const matches = (accept: Accept, r: Result, plan: Plan): boolean =>
    accept.check === r.check &&
    (accept.probe === undefined ||
        same(r.invocation, [plan.command, ...plan.programArgs, ...accept.probe]));

export interface Accepted {
    /** The results, with each accepted failure or warning marked. */
    results: Result[];
    /** Accepted findings that no longer occur: every result they name passed. */
    stale: Accept[];
}

/**
 * Marks the failures and warnings the config accepts. A verdict never changes;
 * an accepted result only stops counting toward the exit code.
 */
export function applyAccepts(results: readonly Result[], plan: Plan): Accepted {
    const used = new Set<Accept>();
    const marked = results.map((r) => {
        if (r.verdict !== 'fail' && r.verdict !== 'warn') return r;
        const accept = plan.accept.find((a) => matches(a, r, plan));
        if (!accept) return r;
        used.add(accept);
        return { ...r, accepted: { reason: accept.reason } };
    });
    // Stale only when it was looked for and not found: a skipped check (write-error
    // on macOS) says nothing about whether the finding is still there.
    const stale = plan.accept.filter((a) => {
        if (used.has(a)) return false;
        const own = results.filter((r) => matches(a, r, plan));
        return own.length > 0 && own.every((r) => r.verdict === 'pass');
    });
    return { results: marked, stale };
}

/** How a stale accepted finding is named in the note about it. */
export const describeAccept = ({ check, probe }: Accept): string =>
    probe === undefined ? check : `${check} for ${shown(probe)}`;
