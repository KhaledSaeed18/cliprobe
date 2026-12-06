/** `info` is the only verdict of an info check: a measurement or observation, never a failure. */
export type Verdict = 'pass' | 'fail' | 'warn' | 'skip' | 'error' | 'info';

/** A signal's name, such as "SIGINT": a plain string, so the published types need no @types/node. */
export type SignalName = string;

/** One check's outcome for one invocation, with the evidence that led to it. */
export interface Result {
    check: string;
    invocation: string[];
    verdict: Verdict;
    reason: string;
    evidence?: string;
    /**
     * Set when the config file accepts this failure or warning: why. The verdict
     * stays as it is, but the result no longer counts toward the exit code.
     */
    accepted?: { reason: string };
}

/** A verdict and its explanation, before it is attached to an invocation. */
export interface Judgement {
    verdict: Verdict;
    reason: string;
    evidence?: string;
}

/** One way to run the program under test. */
export interface Probe {
    /** Its arguments, with {fixture} already replaced by the target's `fixtureDir`. */
    args: string[];
    /**
     * The user named it (args after the command, --probe, or --bare); false for the
     * default --version and --help, which finish at once.
     */
    own: boolean;
    /** The --bare probe: the program with no arguments of its own. */
    bare?: boolean;
}

/** The program under test and the probes to run it with. */
export interface Target {
    command: string;
    /**
     * Arguments that belong to the program and start every probe, such as the script
     * in `node ./cli.js`. Only a config file's `command` sets them.
     */
    programArgs?: string[];
    /** In order: the probe given after the command (or the defaults, or --bare), then each --probe. */
    probes: Probe[];
    /** The directory of hostile file names, when an argument asked for one. */
    fixtureDir?: string;
}

export interface Context {
    /** Kill a single probe run after this many milliseconds. */
    timeout: number;
    /** Probes that a check saw still running at the timeout; see core/long-running.ts. */
    longRunning?: Set<string>;
}

export interface Check {
    /** Stable identifier used by --check and in JSON output. */
    name: string;
    /** "check" can fail; "info" only reports and never fails. */
    kind: 'check' | 'info';
    /** One line for --help. */
    summary: string;
    run(target: Target, ctx: Context): Promise<Result[]>;
}
