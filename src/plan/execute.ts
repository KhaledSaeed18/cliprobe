import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECKS, selectChecks } from '../checks/index.ts';
import { collapseResults, createFixture, expandFixture, usesFixture } from '../core/fixture.ts';
import { onInterrupt } from '../core/interrupt.ts';
import type { Check, Result, Target } from '../core/types.ts';
import { commandProblem } from '../core/which.ts';
import type { Report } from '../report/types.ts';
import { describeWriteError } from '../report/write.ts';
import { VERSION } from '../version.ts';
import type { Accept } from './config.ts';
import { ProbeError, UsageError } from './errors.ts';
import { applyAccepts, type Plan } from './plan.ts';

/**
 * The checks a plan runs, after everything that can stop a run before any probe
 * starts: an unknown check, no check left, an unsupported platform, a command
 * that can't be run, no temporary folder. Each is a ProbeError.
 */
export function prepare(plan: Plan, platform: NodeJS.Platform = process.platform): Check[] {
    const { checks, unknown } = selectChecks(plan.checks, plan.skip);
    if (unknown.length) {
        const available = CHECKS.map((c) => c.name).join(', ');
        const quoted = unknown.map((n) => `"${n}"`).join(', ');
        throw new UsageError(`unknown check ${quoted} (available: ${available})`);
    }
    if (checks.length === 0) throw new UsageError('skip leaves no check to run');
    if (platform === 'win32') {
        throw new ProbeError(
            'PLATFORM',
            'Windows is not supported yet (the closed-pipe check needs mkfifo).'
        );
    }
    // Every check would only say it could not start the command, so say it once.
    const problem = commandProblem(plan.command);
    if (problem !== undefined) throw new ProbeError('COMMAND', problem);
    // Every run gets a HOME of its own there.
    try {
        rmdirSync(mkdtempSync(join(tmpdir(), 'cliprobe-')));
    } catch (error) {
        throw new ProbeError(
            'PLATFORM',
            `cannot create a temporary folder in ${tmpdir()} (${describeWriteError(error)}); set TMPDIR to a folder you can write to`
        );
    }
    return checks;
}

export interface Execution {
    report: Report;
    /** Findings the plan accepts that no longer occur. */
    stale: Accept[];
}

/** Runs the checks on every probe of the plan and settles the report. */
export async function execute(plan: Plan, checks: readonly Check[]): Promise<Execution> {
    const probes = plan.probes.map((p) => ({ ...p, args: [...plan.programArgs, ...p.args] }));
    const fixture = probes.some((p) => usesFixture(p.args)) ? createFixture() : undefined;
    // The hostile file names must not stay behind if cliprobe is interrupted.
    const unregister = fixture && onInterrupt(() => fixture.cleanup());
    const results: Result[] = [];
    try {
        const target: Target = {
            command: plan.command,
            ...(plan.programArgs.length ? { programArgs: plan.programArgs } : {}),
            probes: fixture
                ? probes.map((p) => ({ ...p, args: expandFixture(p.args, fixture.dir) }))
                : probes,
            ...(fixture ? { fixtureDir: fixture.dir } : {}),
        };
        const ctx = { timeout: plan.timeout, longRunning: new Set<string>() };
        for (const check of checks) {
            results.push(...(await check.run(target, ctx)));
        }
    } finally {
        unregister?.();
        fixture?.cleanup();
    }
    // Report the placeholder, not a temporary path that no longer exists. Collapse
    // before formatting, so column widths fit the text that is shown.
    const accepted = applyAccepts(fixture ? collapseResults(results, fixture) : results, plan);
    return {
        report: {
            version: VERSION,
            command: plan.command,
            checks: checks.map((c) => c.name),
            strict: plan.strict,
            results: accepted.results,
        },
        stale: accepted.stale,
    };
}

/**
 * 0 no failures, 1 a check failed (or, with `strict`, warned), 2 nothing could be
 * judged because something could not run. A failure or warning the config
 * accepts doesn't count.
 */
export function exitCodeFor(
    results: readonly Pick<Result, 'verdict' | 'accepted'>[],
    strict = false
): 0 | 1 | 2 {
    if (results.some((r) => failsRun(r, strict))) return 1;
    const judged = results.some((r) => r.verdict !== 'error' && r.verdict !== 'skip');
    if (!judged && results.some((r) => r.verdict === 'error')) return 2;
    return 0;
}

/** Whether this result alone makes the run exit 1. */
export const failsRun = (
    r: Pick<Result, 'verdict' | 'accepted'>,
    strict: boolean
): boolean => !r.accepted && (r.verdict === 'fail' || (strict && r.verdict === 'warn'));
