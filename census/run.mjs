#!/usr/bin/env node
// Runs cliprobe on a list of commands, each in a throwaway container without a
// network, and writes the results to census/results/.
//
//   pnpm build && node census/run.mjs [--list watch] [--jobs 3] [--only <command>]...
//
// The default list is census/packages.json: every command of the top 100
// packages, probed with --version and --help (results/top-100.{json,md}).
// --list watch runs census/watch/list.json instead: watch and serve modes, each
// in a small project (results/watch.{json,md}).
//
// It tests the cliprobe in dist/, so a census of a change needs no release.
// Third-party commands never run on the host: the image is built with the
// network on (npm install, no install scripts), and every run has none.
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const RESULTS = join(HERE, 'results');
/** A whole cliprobe run of one command: eleven checks, two probes, some at the 15 s timeout. */
const RUN_TIMEOUT_MS = 10 * 60 * 1000;
const VERDICTS = ['fail', 'warn', 'pass', 'skip', 'error'];

const say = (text) => process.stdout.write(text + '\n');
/** A run's command line, for a person. */
const invocationOf = (run) => [run.command, ...(run.args ?? [])].join(' ');

function options(argv) {
    const opts = { jobs: 3, only: [], list: 'top-100' };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--jobs') opts.jobs = Number(argv[++i]);
        else if (argv[i] === '--list') opts.list = argv[++i];
        else if (argv[i] === '--only') opts.only.push(argv[++i]);
        else throw new Error(`unknown option ${argv[i]}`);
    }
    if (!Number.isInteger(opts.jobs) || opts.jobs < 1) throw new Error('--jobs needs a number');
    if (!(opts.list in CENSUSES)) throw new Error('--list needs "top-100" or "watch"');
    return opts;
}

/** The two censuses: where each list and image come from, and what its report is called. */
const CENSUSES = {
    'top-100': {
        list: join(HERE, 'packages.json'),
        context: HERE,
        image: 'cliprobe-census',
        title: 'Census of the top 100 npm commands',
        probed: (n) => `${n} commands, probed with \`--version\` and \`--help\`.`,
        pinnedIn: 'census/packages.json',
        /** Every command a package installs, probed as a first try: no arguments given. */
        commands: (list) =>
            list.packages.flatMap((p) =>
                p.bins.map((command) => ({
                    package: p.name,
                    version: p.version,
                    command,
                    args: [],
                }))
            ),
    },
    watch: {
        list: join(HERE, 'watch', 'list.json'),
        context: join(HERE, 'watch'),
        image: 'cliprobe-watch',
        listed: true,
        title: 'Census of watch and serve modes',
        probed: (n) =>
            `${n} invocations that keep running, each in the project in \`census/watch/project\`.`,
        pinnedIn: 'census/watch/list.json',
        /** One invocation each, exactly as listed. */
        commands: (list) =>
            list.probes.map((entry) => ({
                package: entry.package,
                version: list.packages.find((p) => p.name === entry.package).version,
                command: entry.command,
                args: entry.args,
            })),
    },
};

/** Every file below a directory, sorted, as paths relative to it. */
function filesIn(dir, prefix = '') {
    return readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : 1))
        .flatMap((entry) =>
            entry.isDirectory()
                ? filesIn(join(dir, entry.name), `${prefix}${entry.name}/`)
                : [`${prefix}${entry.name}`]
        );
}

/** Builds the image for this exact list; the tag changes when the list, the Dockerfile or the project does. */
function buildImage(census, list) {
    const dependencies = Object.fromEntries(list.packages.map((p) => [p.name, p.version]));
    const manifest = JSON.stringify({ name: 'census', private: true, dependencies }, null, 2);
    const dockerfile = readFileSync(join(census.context, 'Dockerfile'), 'utf8');
    const project = join(census.context, 'project');
    const hash = createHash('sha256').update(manifest).update(dockerfile);
    if (existsSync(project)) {
        for (const file of filesIn(project)) {
            hash.update(file).update(readFileSync(join(project, file)));
        }
    }
    const tag = `${census.image}:${hash.digest('hex').slice(0, 12)}`;
    const have = execFileSync('docker', ['images', '-q', tag], { encoding: 'utf8' }).trim();
    if (have) return tag;
    say(`building ${tag} (${list.packages.length} packages; a few minutes)`);
    const context = mkdtempSync(join(tmpdir(), 'cliprobe-census-'));
    try {
        writeFileSync(join(context, 'package.json'), manifest);
        cpSync(join(census.context, 'Dockerfile'), join(context, 'Dockerfile'));
        if (existsSync(project)) cpSync(project, join(context, 'project'), { recursive: true });
        execFileSync('docker', ['build', '--quiet', '--tag', tag, context], { stdio: 'inherit' });
    } finally {
        rmSync(context, { recursive: true, force: true });
    }
    return tag;
}

/** One invocation's cliprobe report, from a container with no network. */
function probe(tag, command, commandArgs, bare) {
    const args = [
        'run',
        '--rm',
        '--init', // without an init, orphans stay zombies and look like leftovers
        '--network',
        'none',
        // dist/cli.js reads its version from the package.json one level up.
        '--volume',
        `${DIST}:/cliprobe/dist:ro`,
        '--volume',
        `${join(DIST, '../package.json')}:/cliprobe/package.json:ro`,
        tag,
        'node',
        '/cliprobe/dist/cli.js',
        '--json',
        // A listed invocation without arguments is the command alone, not --version and --help.
        ...(bare ? ['--bare'] : []),
        '--',
        command,
        ...commandArgs,
    ];
    return new Promise((resolve) => {
        execFile(
            'docker',
            args,
            { timeout: RUN_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 },
            (error, stdout, stderr) => {
                const exit = error ? (typeof error.code === 'number' ? error.code : null) : 0;
                try {
                    resolve({ exit, report: JSON.parse(stdout) });
                } catch {
                    // Exit 2 with no report: cliprobe could not run the command at all.
                    resolve({ exit, problem: (stderr || String(error)).trim().slice(0, 300) });
                }
            }
        );
    });
}

/** What the census keeps of a result: the verdict, and for a finding, why. */
function compact({ check, invocation, verdict, reason, evidence }) {
    const finding = verdict === 'fail' || verdict === 'warn' || verdict === 'error';
    return {
        check,
        args: invocation.slice(1),
        verdict,
        ...(finding ? { reason } : {}),
        ...(finding && evidence !== undefined ? { evidence: evidence.slice(0, 300) } : {}),
    };
}

/** Runs `work` on every item, `jobs` at a time, keeping the order of the results. */
async function pool(items, jobs, work) {
    const results = Array.from({ length: items.length });
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await work(items[i], i);
        }
    };
    await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, worker));
    return results;
}

/** Text from a probed program, with every control character and bidi override shown, not sent. */
const visible = (text) =>
    text.replaceAll(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, (c) =>
        c === '\n' ? ' ' : `\\x${c.codePointAt(0).toString(16).padStart(2, '0')}`
    );
const cell = (text) => visible(text).replaceAll('|', '\\|');
const code = (text) => `\`${visible(text).replaceAll('`', "'")}\``;

/** The census as Markdown: counts for each check, then every finding with its evidence. */
function summarize(census, kind) {
    const checks = [...new Set(census.runs.flatMap((r) => (r.results ?? []).map((x) => x.check)))];
    const all = census.runs.flatMap((run) =>
        (run.results ?? []).map((result) => ({ ...result, command: run.command, run }))
    );
    const lines = [
        `# ${kind.title}`,
        '',
        `cliprobe ${census.cliprobe}, ${census.date}, ${census.platform}, Node.js ${census.node}, offline in a container.`,
        `${census.packages} packages, ${kind.probed(census.runs.length)}`,
        `Written by \`census/run.mjs\`; the pinned versions are in \`${kind.pinnedIn}\`.`,
        '',
        '| Check | Fail | Warn | Pass | Skip | Could not run |',
        '| --- | --- | --- | --- | --- | --- |',
    ];
    for (const check of checks) {
        const own = all.filter((r) => r.check === check);
        const counts = VERDICTS.map((v) => own.filter((r) => r.verdict === v).length);
        lines.push(`| ${check} | ${counts.join(' | ')} |`);
    }
    const unrun = census.runs.filter((r) => r.problem !== undefined);
    if (unrun.length) {
        lines.push('', `## Could not start (${unrun.length})`, '');
        for (const r of unrun) {
            lines.push(`- ${code(invocationOf(r))} (${r.package}): ${cell(r.problem)}`);
        }
    }
    for (const verdict of ['fail', 'warn']) {
        for (const check of checks) {
            const own = all.filter((r) => r.check === check && r.verdict === verdict);
            if (own.length === 0) continue;
            lines.push(
                '',
                `## ${check}: ${own.length} ${verdict === 'fail' ? 'failed' : 'warned'}`,
                ''
            );
            lines.push('| Command | Package | Result |', '| --- | --- | --- |');
            for (const r of own) {
                const evidence = r.evidence ? `<br>${code(cell(r.evidence).slice(0, 160))}` : '';
                const invocation = code([r.command, ...r.args].join(' '));
                const from = `${r.run.package}@${r.run.version}`;
                lines.push(`| ${invocation} | ${from} | ${cell(r.reason)}${evidence} |`);
            }
        }
    }
    return lines.join('\n') + '\n';
}

const opts = options(process.argv.slice(2));
if (!existsSync(join(DIST, 'cli.js'))) throw new Error('no dist/cli.js: run "pnpm build" first');
const kind = CENSUSES[opts.list];
const list = JSON.parse(readFileSync(kind.list, 'utf8'));
const commands = kind
    .commands(list)
    .filter((c) => opts.only.length === 0 || opts.only.includes(c.command));
const tag = buildImage(kind, list);
const inside = (...command) =>
    execFileSync('docker', ['run', '--rm', '--network', 'none', tag, ...command], {
        encoding: 'utf8',
    }).trim();

let done = 0;
const runs = await pool(commands, opts.jobs, async (c) => {
    const { exit, report, problem } = await probe(
        tag,
        c.command,
        c.args,
        kind.listed && c.args.length === 0
    );
    say(`${String(++done).padStart(3)}/${commands.length}  exit ${exit}  ${invocationOf(c)}`);
    const { args, ...id } = c;
    return {
        ...id,
        // A listed invocation's own arguments; the top 100 are probed with --version and --help.
        ...(kind.listed ? { args } : {}),
        exit,
        ...(report
            ? { summary: report.summary, results: report.results.map(compact) }
            : { problem }),
    };
});

const census = {
    cliprobe: JSON.parse(readFileSync(join(DIST, '../package.json'), 'utf8')).version,
    date: new Date().toISOString().slice(0, 10),
    platform: inside('uname', '-sm'),
    node: inside('node', '--version').replace(/^v/, ''),
    list: { source: list.source, pinned: list.pinned },
    packages: list.packages.length,
    runs,
};
if (opts.only.length) {
    // A partial run is for trying things out; it must not replace the census.
    process.stdout.write(summarize(census, kind));
} else {
    mkdirSync(RESULTS, { recursive: true });
    // One line per command, so a changed verdict is a one-line diff.
    const { runs: all, ...head } = census;
    const lines = all.map((run) => `    ${JSON.stringify(run)}`).join(',\n');
    const json = `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "runs": [\n${lines}\n  ]\n}\n`;
    writeFileSync(join(RESULTS, `${opts.list}.json`), json);
    writeFileSync(join(RESULTS, `${opts.list}.md`), summarize(census, kind));
    say(`wrote ${join(RESULTS, `${opts.list}.json`)} and ${opts.list}.md`);
}
