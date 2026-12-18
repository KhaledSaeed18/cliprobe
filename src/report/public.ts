import type { BaselineResult } from '../checks/baseline.ts';
import type { ClosedPipeResult } from '../checks/closed-pipe.ts';
import type { ColorResult } from '../checks/color.ts';
import type { ControlCharsResult } from '../checks/control-chars.ts';
import type { CtrlCResult } from '../checks/ctrl-c.ts';
import { CHECK_NAMES, type CheckName } from '../checks/index.ts';
import type { HangupResult } from '../checks/hangup.ts';
import type { PipeEscapesResult } from '../checks/pipe-escapes.ts';
import type { RestoreResult } from '../checks/restore.ts';
import type { SigtermResult } from '../checks/sigterm.ts';
import type { StartupResult } from '../checks/startup.ts';
import type { StdinResult } from '../checks/stdin.ts';
import type { SlowPipeResult } from '../checks/slow-pipe.ts';
import type { WriteErrorResult } from '../checks/write-error.ts';
import type { Result, Verdict } from '../core/types.ts';
import type { Report } from './types.ts';

/**
 * Version of the report's shape, described by `schema.json` in the package.
 * It changes only with a major release of cliprobe.
 */
export const SCHEMA_VERSION = 1;

/** A check's own measurements: its result without the fields every result shares. */
type Details<T extends Result> = Omit<T, keyof Result>;

/** What `details` holds for each check, as `schema.json` describes it. */
export interface DetailsByCheck {
    'closed-pipe': Details<ClosedPipeResult>;
    'write-error': Details<WriteErrorResult>;
    'slow-pipe': Details<SlowPipeResult>;
    color: Details<ColorResult>;
    'pipe-escapes': Details<PipeEscapesResult>;
    stdin: Details<StdinResult>;
    'ctrl-c': Details<CtrlCResult>;
    sigterm: Details<SigtermResult>;
    hangup: Details<HangupResult>;
    restore: Details<RestoreResult>;
    'control-chars': Details<ControlCharsResult>;
    startup: Details<StartupResult>;
    baseline: Details<BaselineResult>;
}

/** One check's outcome for one invocation. */
export interface ResultOf<C extends CheckName> {
    check: C;
    /** The command and the arguments that ran. */
    invocation: string[];
    verdict: Verdict;
    /** A sentence for a person; its wording may change, so match on `check` and `verdict`. */
    reason: string;
    /** The line that led to the verdict, when there is one to quote. */
    evidence?: string;
    /** Set when `accept` covers this failure or warning: it no longer fails the run. */
    accepted?: { reason: string };
    /** The check's own measurements. */
    details: DetailsByCheck[C];
}

/** A result of any check; `result.check` narrows `result.details` to that check's. */
export type ReportResult = { [C in CheckName]: ResultOf<C> }[CheckName];

/**
 * One run of cliprobe: what `--format json` prints and what `probe()` returns.
 * Within 1.x, fields are only added.
 */
export interface JsonReport {
    tool: 'cliprobe';
    schemaVersion: typeof SCHEMA_VERSION;
    /** The cliprobe version that made the report. */
    version: string;
    /** The command under test, without its arguments. */
    command: string;
    /** The checks that ran, in order. */
    checks: CheckName[];
    /** Whether warnings fail the run too. */
    strict: boolean;
    /** How many results have each verdict. */
    summary: Record<Verdict, number>;
    results: ReportResult[];
}

const isCheckName = (name: string): name is CheckName =>
    (CHECK_NAMES as readonly string[]).includes(name);

/**
 * The report as data: each result keeps the fields every check shares at the top
 * and moves the check's own measurements into `details`.
 */
export function toJsonReport({ version, command, checks, strict, results }: Report): JsonReport {
    const summary: Record<Verdict, number> = {
        pass: 0,
        fail: 0,
        warn: 0,
        skip: 0,
        error: 0,
        info: 0,
    };
    for (const r of results) summary[r.verdict]++;
    return {
        tool: 'cliprobe',
        schemaVersion: SCHEMA_VERSION,
        version,
        command,
        checks: checks.filter(isCheckName),
        strict,
        summary,
        results: results.map(
            ({ check, invocation, verdict, reason, evidence, accepted, ...details }) =>
                // Each check returns its own result type under its own name; the registry
                // erases that to Result, and the tests hold every report to schema.json.
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion
                ({
                    check,
                    invocation,
                    verdict,
                    reason,
                    ...(evidence === undefined ? {} : { evidence }),
                    ...(accepted === undefined ? {} : { accepted }),
                    details,
                }) as ReportResult
        ),
    };
}

/** The report as the formatters take it: the inverse of toJsonReport(). */
export function fromJsonReport(report: JsonReport): Report {
    return {
        version: report.version,
        command: report.command,
        checks: report.checks,
        strict: report.strict,
        results: report.results.map(
            ({ check, invocation, verdict, reason, evidence, accepted, details }): Result => ({
                ...details,
                check,
                invocation,
                verdict,
                reason,
                ...(evidence === undefined ? {} : { evidence }),
                ...(accepted === undefined ? {} : { accepted }),
            })
        ),
    };
}
