import { safe } from '../core/safe.ts';
import { CONFIG_FILE, loadConfig } from '../plan/config.ts';
import { ProbeError, UsageError } from '../plan/errors.ts';
import { type Execution, execute, exitCodeFor, prepare } from '../plan/execute.ts';
import { describeAccept, type Plan, planFromArgs, planFromConfig } from '../plan/plan.ts';
import { FORMATS } from '../report/index.ts';
import { reportPathProblem, writeReportFile } from '../report/write.ts';
import { VERSION } from '../version.ts';
import { existsSync } from 'node:fs';
import { parseArgs } from './args.ts';
import { HELP } from './help.ts';

export { exitCodeFor };

/** Everything the CLI takes from the process, so tests can run it in-process. */
export interface CliIO {
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    /** Color verdict labels in the human report (stdout is a terminal, NO_COLOR unset). */
    color: boolean;
    platform: NodeJS.Platform;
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
    let checks;
    try {
        plan = planFromArgs(opts);
        // With no command, the project's config file says what to probe.
        const path = opts.config ?? (plan === null && existsSync(CONFIG_FILE) ? CONFIG_FILE : null);
        if (path !== null) plan = planFromConfig(loadConfig(path), path, opts);
        if (plan === null) {
            err(
                `cliprobe: no command given, and no ${CONFIG_FILE} in this directory\nUsage: cliprobe [options] -- <command> [args...]\n`
            );
            return 2;
        }
        checks = prepare(plan, io.platform);
    } catch (error) {
        if (!(error instanceof ProbeError)) throw error;
        err(`cliprobe: ${safe(error.message)}\n`);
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

    const { report, stale }: Execution = await execute(plan, checks);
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
    for (const accept of stale) {
        err(
            `cliprobe: ${safe(plan.configPath ?? CONFIG_FILE)} accepts ${safe(describeAccept(accept))}, which passed: remove it from "accept"\n`
        );
    }
    return exitCodeFor(report.results, plan.strict);
}
