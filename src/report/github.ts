import { randomUUID } from 'node:crypto';
import { shellJoin } from '../core/quote.ts';
import { safe } from '../core/safe.ts';
import type { Result } from '../core/types.ts';
import { formatHuman, showEvidence } from './human.ts';
import type { Report } from './types.ts';

/** The text of a workflow command: GitHub reads `%0A` back as a line break. */
export const commandData = (text: string): string =>
    text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

/** A workflow command's property value, where `:` and `,` also end something. */
export const commandProperty = (text: string): string =>
    commandData(text).replaceAll(':', '%3A').replaceAll(',', '%2C');

/**
 * The annotation level for a result, if it gets one: an error for what fails
 * the step (a failure, could-not-run, a warning under --strict), a warning for
 * other warnings, and a notice for a finding the config file accepts.
 */
export function annotationLevel(r: Result, strict: boolean): 'error' | 'warning' | 'notice' | null {
    if (r.verdict === 'error') return 'error';
    if (r.verdict !== 'fail' && r.verdict !== 'warn') return null;
    if (r.accepted) return 'notice';
    return r.verdict === 'fail' || strict ? 'error' : 'warning';
}

function annotation(r: Result, strict: boolean): string | null {
    const level = annotationLevel(r, strict);
    if (level === null) return null;
    const title = `cliprobe ${r.check}: ${safe(shellJoin(r.invocation))}`;
    const lines = [
        safe(r.reason),
        ...(r.evidence ? [showEvidence(r.evidence)] : []),
        ...(r.accepted ? [`accepted: ${safe(r.accepted.reason)}`] : []),
    ];
    return `::${level} title=${commandProperty(title)}::${commandData(lines.join('\n'))}`;
}

/**
 * For a GitHub Actions step: the human report for the log, then one workflow
 * command per finding, which GitHub shows as an annotation on the run and on the
 * pull request's checks.
 *
 * The report quotes the program under test, and GitHub reads a workflow command
 * from any log line that starts with `::`, even an indented one. So the report
 * is printed with command processing stopped, behind a token made after the
 * program ran, which it therefore can't know and can't use to switch it back on.
 */
export function formatGithub(report: Report): string {
    const token = randomUUID();
    const annotations = report.results
        .map((r) => annotation(r, report.strict))
        .filter((line) => line !== null);
    return [
        `::stop-commands::${token}`,
        formatHuman(report, { color: false }).trimEnd(),
        `::${token}::`,
        ...annotations,
        '',
    ].join('\n');
}
