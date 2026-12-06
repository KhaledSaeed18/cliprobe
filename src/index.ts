/**
 * cliprobe as a library: run the checks from a test suite or a script and get the
 * report as data.
 *
 *     import { failing, probe } from 'cliprobe';
 *
 *     const report = await probe('node ./dist/cli.js', { probes: ['serve --port 0'] });
 *     expect(failing(report)).toEqual([]);
 *
 * The report is exactly what `cliprobe --format json` prints, described by
 * `cliprobe/schema.json`. Within 1.x the functions, their options and the
 * report's fields are only added to.
 */
import { CHECK_NAMES, type CheckName } from './checks/index.ts';
import { runInterruptCleanups } from './core/interrupt.ts';
import type { Verdict } from './core/types.ts';
import { CONFIG_FILE, loadConfig, validateConfig } from './plan/config.ts';
import { ProbeError, type ProbeErrorCode, UsageError } from './plan/errors.ts';
import { execute, exitCodeFor, failsRun, prepare } from './plan/execute.ts';
import { planFromConfig } from './plan/plan.ts';
import { type Format, FORMAT_NAMES, FORMATS, isFormat } from './report/index.ts';
import {
    type DetailsByCheck,
    fromJsonReport,
    type JsonReport,
    type ReportResult,
    type ResultOf,
    toJsonReport,
} from './report/public.ts';
import { VERSION } from './version.ts';

/** A failure or warning the project knows about and lets pass. */
export interface Accept {
    check: CheckName;
    /** The probe's arguments, as written in `probes`; every probe when left out. */
    probe?: string | readonly string[] | undefined;
    /** Why it is accepted; shown in every report. */
    reason: string;
}

/**
 * How to probe a program: the keys of `cliprobe.config.json`, without `command`.
 * Arguments are a string, split like a shell command line (quotes and
 * backslashes, no variables or wildcards), or an array, taken as it is.
 */
export interface ProbeOptions {
    /** More invocations, each the arguments after the program, as `--probe`. */
    probes?: readonly (string | readonly string[])[] | undefined;
    /** Probe the program alone instead of `--version` and `--help`, as `--bare`. */
    bare?: boolean | undefined;
    /** `false` leaves out `--version` and `--help`, so only `probes` run. Default `true`. */
    defaultProbes?: boolean | undefined;
    /** Run only these checks, as `--check`; the info checks run only when named. */
    checks?: readonly CheckName[] | undefined;
    /** Leave these checks out, as `--skip`. */
    skip?: readonly CheckName[] | undefined;
    /** Warnings fail too, as `--strict`: it changes `exitCode()` and `failing()`. */
    strict?: boolean | undefined;
    /** Kill a probe after this many milliseconds. Default 15000. */
    timeout?: number | undefined;
    /** Known failures and warnings: each stays in the report but no longer fails the run. */
    accept?: readonly Accept[] | undefined;
}

/** A config file's content: the program, then the options of `probe()`, all filled in. */
export interface ProbeConfig {
    /** The program: the command, then any arguments that belong to it. */
    command: string[];
    probes: string[][];
    bare: boolean;
    defaultProbes: boolean;
    checks: CheckName[];
    skip: CheckName[];
    strict: boolean;
    timeout: number | undefined;
    accept: { check: CheckName; probe?: string[]; reason: string }[];
}

let cleansUpOnExit = false;
/**
 * A probe runs in its own process group, so nothing stops it when the process
 * that called probe() ends early (a test runner told to quit). On exit, kill
 * whatever is still running and remove the temporary directories.
 */
function cleanUpOnExit(): void {
    if (cleansUpOnExit) return;
    cleansUpOnExit = true;
    process.once('exit', runInterruptCleanups);
}

/**
 * Runs cliprobe's checks on a program and returns the report.
 *
 * `command` is the whole program, as a config file's `command`: with
 * `'node ./dist/cli.js'`, the probes are `--version`, `--help` and each of
 * `options.probes`, all after the script.
 *
 * A check that fails is a result, never an exception. It rejects with a
 * `ProbeError` only when the run can't start: a mistake in the options
 * (`code: 'USAGE'`), a command that can't be run (`'COMMAND'`), or Windows
 * (`'PLATFORM'`).
 *
 * The program runs in the current directory, without a shell, with a temporary
 * HOME and a minimal environment. Only probe programs you trust.
 */
export async function probe(
    command: string | readonly string[],
    options: ProbeOptions = {}
): Promise<JsonReport> {
    const plan = planFromConfig(validateConfig({ ...options, command }, 'probe()'), 'probe()');
    const checks = prepare(plan);
    cleanUpOnExit();
    const { report } = await execute(plan, checks);
    return toJsonReport(report);
}

const isCheckName = (name: string): name is CheckName =>
    (CHECK_NAMES as readonly string[]).includes(name);

/**
 * Reads a config file, `cliprobe.config.json` in the current directory unless
 * `path` says otherwise, so a test can probe exactly what `npx cliprobe` does:
 *
 *     const { command, ...options } = readConfig();
 *     const report = await probe(command, options);
 *
 * It throws a `ProbeError` with `code: 'USAGE'` for a file that is missing or has a mistake.
 */
export function readConfig(path: string = CONFIG_FILE): ProbeConfig {
    const config = loadConfig(path);
    const names = (key: string, list: readonly string[]): CheckName[] => {
        const unknown = list.find((name) => !isCheckName(name));
        if (unknown !== undefined) {
            throw new UsageError(
                `${path}: "${key}" names an unknown check "${unknown}" (available: ${CHECK_NAMES.join(', ')})`
            );
        }
        return list.filter(isCheckName);
    };
    return {
        ...config,
        checks: names('checks', config.checks),
        skip: names('skip', config.skip),
        accept: config.accept.map((accept, i) => {
            const [check] = names(`accept[${i}].check`, [accept.check]);
            return { ...accept, check: check ?? 'closed-pipe' };
        }),
    };
}

/**
 * The report as text in one of the CLI's formats: `human` (the default), `json`,
 * `markdown`, `junit` or `github`. Text from the probed program is escaped as in
 * the CLI, so the result is safe to print. `color` paints the verdicts of the
 * human format; it is off unless asked for.
 */
export function formatReport(
    report: JsonReport,
    format: Format = 'human',
    options: { color?: boolean | undefined } = {}
): string {
    if (!isFormat(format)) {
        throw new UsageError(
            `formatReport(): unknown format "${String(format)}" (one of ${FORMAT_NAMES.join(', ')})`
        );
    }
    return FORMATS[format](fromJsonReport(report), { color: options.color ?? false });
}

/**
 * The results that fail the run: every `fail`, and with `strict` every `warn`,
 * except those `accept` covers. Empty when the CLI would exit 0 or 2.
 */
export function failing(report: JsonReport): ReportResult[] {
    return report.results.filter((r) => failsRun(r, report.strict));
}

/**
 * The exit code the CLI gives this report: 0 no failures, 1 a check failed (or
 * warned, with `strict`), 2 nothing could be judged because the command could not run.
 */
export function exitCode(report: JsonReport): 0 | 1 | 2 {
    return exitCodeFor(report.results, report.strict);
}

/** The cliprobe version, as in the report's `version`. */
export const version: string = VERSION;

export { CHECK_NAMES, CONFIG_FILE, FORMAT_NAMES, ProbeError };
export type {
    CheckName,
    DetailsByCheck,
    Format,
    JsonReport as Report,
    ProbeErrorCode,
    ReportResult,
    ResultOf,
    Verdict,
};
