import type { Result, Verdict } from '../core/types.ts';

export type VerdictCounts = Record<Verdict, number>;

export function countVerdicts(results: readonly Result[]): VerdictCounts {
    const counts: VerdictCounts = { pass: 0, fail: 0, warn: 0, skip: 0, error: 0, info: 0 };
    for (const r of results) counts[r.verdict]++;
    return counts;
}

/** How many failures and warnings the config file accepts, so they don't fail the run. */
export const countAccepted = (results: readonly Result[]): number =>
    results.filter((r) => r.accepted).length;

/**
 * "2 failed, 0 warned, 2 passed, 2 skipped", plus info and could-not-run when
 * present, a note when --strict makes warnings fail, and how many of the failures
 * and warnings the config file accepts.
 */
export function summaryLine(c: VerdictCounts, strict = false, accepted = 0): string {
    const info = c.info ? `, ${c.info} info` : '';
    const errors = c.error ? `, ${c.error} could not run` : '';
    const mode = strict ? ' (--strict: warnings fail)' : '';
    const known = accepted ? ` (${accepted} accepted in the config)` : '';
    return `${c.fail} failed, ${c.warn} warned, ${c.pass} passed, ${c.skip} skipped${info}${errors}${mode}${known}`;
}
