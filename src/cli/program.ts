import { CHECKS, selectChecks } from '../checks/index.ts';
import { collapseResults, createFixture, expandFixture, usesFixture } from '../core/fixture.ts';
import { onInterrupt } from '../core/interrupt.ts';
import { safe } from '../core/safe.ts';
import { commandProblem } from '../core/which.ts';
import type { Result, Target } from '../core/types.ts';
import { FORMATS, type Report } from '../report/index.ts';
import { reportPathProblem, writeReportFile } from '../report/write.ts';
import { VERSION } from '../version.ts';
import { existsSync } from 'node:fs';
import { parseArgs } from './args.ts';
import { CONFIG_FILE, loadConfig } from './config.ts';
import { HELP } from './help.ts';
import { applyAccepts, describeAccept, type Plan, planFromArgs, planFromConfig } from './plan.ts';
import { UsageError } from './usage.ts';

/** Everything the CLI takes from the process, so tests can run it in-process. */
export interface CliIO {
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    /** Color verdict labels in the human report (stdout is a terminal, NO_COLOR unset). */
    color: boolean;
    platform: NodeJS.Platform;
}

/**
 * 0 no failures, 1 a check failed (or, with `strict`, warned), 2 nothing could be
 * judged because something could not run. A failure or warning the config file
 * accepts doesn't count.
 */
export function exitCodeFor(results: readonly Result[], strict = false): number {
    const counts = (r: Result): boolean =>
        !r.accepted && (r.verdict === 'fail' || (strict && r.verdict === 'warn'));
    if (results.some(counts)) return 1;
    const judged = results.some((r) => r.verdict !== 'error' && r.verdict !== 'skip');
    if (!judged && results.some((r) => r.verdict === 'error')) return 2;
    return 0;
}

/** The whole CLI: parses argv, runs the checks, reports, and returns the exit code. */
export async function run(argv: readonly string[], io: CliIO): Promise<number> {
    const out = io.stdout;
    const err = io.stderr;
    let opts;
    try {
        opts = parseArgs(argv);
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        err(`cliprobe: ${safe(error.message)}\nRun "cliprobe --help" for usage.\n`);
        return 2;
    }
    if (opts.help) {
        out(HELP + '\n');
        return 0;
    }
    if (opts.version) {
        out(VERSION + '\n');
        return 0;
    }
    let plan: Plan | null;
    try {
        plan = planFromArgs(opts);
        // With no command, the project's config file says what to probe.
        const path = opts.config ?? (plan === null && existsSync(CONFIG_FILE) ? CONFIG_FILE : null);
        if (path !== null) plan = planFromConfig(loadConfig(path), path, opts);
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        err(`cliprobe: ${safe(error.message)}\n`);
        return 2;
    }
    if (plan === null) {
        err(
            `cliprobe: no command given, and no ${CONFIG_FILE} in this directory\nUsage: cliprobe [options] -- <command> [args...]\n`
        );
        return 2;
    }
    const { checks, unknown } = selectChecks(plan.checks, plan.skip);
    if (unknown.length) {
        const available = CHECKS.map((c) => c.name).join(', ');
        const quoted = unknown.map((n) => `"${n}"`).join(', ');
        err(`cliprobe: unknown check ${quoted} (available: ${available})\n`);
        return 2;
    }
    if (checks.length === 0) {
        err('cliprobe: --skip leaves no check to run\n');
        return 2;
    }
    if (io.platform === 'win32') {
        err('cliprobe: Windows is not supported yet (the closed-pipe check needs mkfifo).\n');
        return 2;
    }

    // Every check would only say it could not start the command, so say it once.
    const problem = commandProblem(plan.command);
    if (problem !== undefined) {
        err(`cliprobe: ${safe(problem)}\n`);
        return 2;
    }
    // A report path that can't be written would throw away every result at the end.
    const pathProblem =
        opts.outputFile === undefined ? undefined : reportPathProblem(opts.outputFile);
    if (pathProblem !== undefined) {
        err(
            `cliprobe: cannot write the report to ${safe(opts.outputFile ?? '')}: ${safe(pathProblem)}\n`
        );
        return 2;
    }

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
    const report: Report = {
        version: VERSION,
        command: plan.command,
        checks: checks.map((c) => c.name),
        strict: plan.strict,
        results: accepted.results,
    };
    const { color } = io;
    if (opts.outputFile) {
        let failure: string | undefined;
        try {
            await writeReportFile(opts.outputFile, FORMATS[opts.format](report, { color: false }));
        } catch (error) {
            failure = error instanceof Error ? error.message : String(error);
        }
        // The results still reach the log when the file can't take them.
        out(FORMATS.human(report, { color }));
        if (failure !== undefined) {
            err(`cliprobe: could not write ${safe(opts.outputFile)}: ${safe(failure)}\n`);
            return 2;
        }
    } else {
        out(FORMATS[opts.format](report, { color }));
    }
    // After the report, and on stderr, so it can't end up inside a JSON or XML one.
    for (const stale of accepted.stale) {
        err(
            `cliprobe: ${safe(plan.configPath ?? CONFIG_FILE)} accepts ${safe(describeAccept(stale))}, which passed: remove it from "accept"\n`
        );
    }
    return exitCodeFor(report.results, plan.strict);
}
