import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { afterAll, describe, expect, it } from 'vitest';
import { parseArgs } from '../src/cli/args.ts';
import { CONFIG_FILE, parseConfig } from '../src/plan/config.ts';
import { applyAccepts, planFromArgs, planFromConfig } from '../src/plan/plan.ts';
import { exitCodeFor } from '../src/cli/program.ts';
import type { Result, Verdict } from '../src/core/types.ts';
import { FORMATS, type Report as RenderReport } from '../src/report/index.ts';
import { assertValidReport, cliprobe, fixture, type Report } from './helpers/cli.ts';

const node = process.execPath;
const dir = mkdtempSync(join(tmpdir(), 'cliprobe-config-test-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let files = 0;
/** Writes a config file and returns its path. */
function configFile(config: unknown, name = `${++files}.json`): string {
    const path = join(dir, name);
    writeFileSync(path, typeof config === 'string' ? config : JSON.stringify(config));
    return path;
}

const parse = (config: unknown): ReturnType<typeof parseConfig> =>
    parseConfig(typeof config === 'string' ? config : JSON.stringify(config), 'c.json');

describe('parseConfig', () => {
    it('reads every key, with arguments as a string or an array', () => {
        const config = parse({
            $schema: './schema.json',
            command: 'node "./my cli.js"',
            probes: ['serve --port 0', ['scan', 'a b']],
            bare: false,
            defaultProbes: false,
            checks: ['ctrl-c'],
            skip: ['restore'],
            strict: true,
            timeout: 2000,
            accept: [
                { check: 'ctrl-c', probe: 'serve --port 0', reason: 'on purpose' },
                { check: 'sigterm', reason: 'everywhere' },
            ],
        });
        expect(config).toEqual({
            command: ['node', './my cli.js'],
            probes: [
                ['serve', '--port', '0'],
                ['scan', 'a b'],
            ],
            bare: false,
            defaultProbes: false,
            checks: ['ctrl-c'],
            skip: ['restore'],
            strict: true,
            timeout: 2000,
            accept: [
                { check: 'ctrl-c', probe: ['serve', '--port', '0'], reason: 'on purpose' },
                { check: 'sigterm', reason: 'everywhere' },
            ],
        });
    });

    it('reads a file that starts with a byte order mark', () => {
        const bom = String.fromCharCode(0xfeff);
        expect(parse(`${bom}{ "command": "tool" }`).command).toEqual(['tool']);
    });

    it('fills in what a minimal file leaves out', () => {
        expect(parse({ command: 'tool' })).toEqual({
            command: ['tool'],
            probes: [],
            bare: false,
            defaultProbes: true,
            checks: [],
            skip: [],
            strict: false,
            timeout: undefined,
            accept: [],
        });
    });

    it.each([
        ['{', /c\.json: not valid JSON/],
        ['[]', /must hold a JSON object/],
        [{}, /needs a "command"/],
        [{ command: '' }, /"command" is empty/],
        [{ command: [''] }, /"command" is empty/],
        [{ command: 5 }, /"command" must be a string or an array of strings/],
        [{ command: 'tool "x' }, /"command" has an unclosed double quote/],
        [{ command: 'tool', probe: ['x'] }, /unknown key "probe" \(known: command, probes/],
        [{ command: 'tool', probes: 'serve' }, /"probes" must be an array/],
        [{ command: 'tool', probes: [''] }, /"probes\[0\]" is empty; use "bare": true/],
        [{ command: 'tool', probes: [7] }, /"probes\[0\]" must be a string/],
        [{ command: 'tool', bare: 'yes' }, /"bare" must be true or false/],
        [{ command: 'tool', defaultProbes: 0 }, /"defaultProbes" must be true or false/],
        [{ command: 'tool', checks: 'color' }, /"checks" must be an array of check names/],
        [{ command: 'tool', timeout: 0 }, /"timeout" must be a whole number/],
        [{ command: 'tool', timeout: '5' }, /"timeout" must be a whole number/],
        [{ command: 'tool', accept: {} }, /"accept" must be an array/],
        [{ command: 'tool', accept: ['color'] }, /"accept\[0\]" must be an object/],
        [{ command: 'tool', accept: [{ reason: 'r' }] }, /"accept\[0\]" needs a "check" name/],
        [{ command: 'tool', accept: [{ check: 'color' }] }, /needs a "reason"/],
        [{ command: 'tool', accept: [{ check: 'color', reason: ' ' }] }, /needs a "reason"/],
        [
            { command: 'tool', accept: [{ check: 'color', reason: 'r', why: 1 }] },
            /"accept\[0\]" has an unknown key "why"/,
        ],
        [
            { command: 'tool', accept: [{ check: 'color', reason: 'r', probe: 3 }] },
            /"accept\[0\]\.probe" must be a string/,
        ],
    ])('rejects %j', (config, message) => {
        expect(() => parse(config)).toThrow(message);
    });
});

describe('planFromConfig', () => {
    const plan = (config: unknown, argv: string[] = []): ReturnType<typeof planFromConfig> =>
        planFromConfig(parse(config), 'c.json', parseArgs(argv));

    it('splits the command into the program and its arguments, and keeps the default probes', () => {
        const p = plan({ command: 'node ./cli.js', probes: ['serve'] });
        expect(p.command).toBe('node');
        expect(p.programArgs).toEqual(['./cli.js']);
        expect(p.probes).toEqual([
            { args: ['--version'], own: false },
            { args: ['--help'], own: false },
            { args: ['serve'], own: true },
        ]);
        expect(p.timeout).toBe(15000);
        expect(p.configPath).toBe('c.json');
    });

    it('probes the bare program when the file or the command line says so', () => {
        const bare = [{ args: [], own: true, bare: true }];
        expect(plan({ command: 'tool', bare: true }).probes).toEqual(bare);
        expect(plan({ command: 'tool' }, ['--bare']).probes).toEqual(bare);
    });

    it('leaves out --version and --help when defaultProbes is false', () => {
        const only = plan({ command: 'tool', probes: ['serve'], defaultProbes: false });
        expect(only.probes).toEqual([{ args: ['serve'], own: true }]);
        // --bare still probes the program alone, and --probe can supply the only probe.
        expect(plan({ command: 'tool', defaultProbes: false, bare: true }).probes).toEqual([
            { args: [], own: true, bare: true },
        ]);
        expect(plan({ command: 'tool', defaultProbes: false }, ['--probe', 'x']).probes).toEqual([
            { args: ['x'], own: true },
        ]);
        expect(() => plan({ command: 'tool', defaultProbes: false })).toThrow(
            /nothing to probe: "defaultProbes" is false and "probes" is empty/
        );
    });

    it('lets the command line add probes and skips, and replace checks and the timeout', () => {
        const config = {
            command: 'tool',
            probes: ['serve'],
            checks: ['color', 'stdin'],
            skip: ['stdin'],
            timeout: 2000,
        };
        const p = plan(config, [
            '--probe=watch',
            '--skip=restore,stdin',
            '--check=ctrl-c',
            '--timeout=900',
            '--strict',
        ]);
        expect(p.probes.map((probe) => probe.args)).toEqual([
            ['--version'],
            ['--help'],
            ['serve'],
            ['watch'],
        ]);
        expect(p.skip).toEqual(['stdin', 'restore']);
        expect(p.checks).toEqual(['ctrl-c']);
        expect(p.timeout).toBe(900);
        expect(p.strict).toBe(true);
        const plain = plan(config);
        expect(plain.checks).toEqual(['color', 'stdin']);
        expect(plain.timeout).toBe(2000);
        expect(plain.strict).toBe(false);
    });

    it.each([
        [{ command: 'tool', probes: ['serve', 'serve'] }, [], /the probe "serve" is given twice/],
        [
            { command: 'tool', probes: ['--help'] },
            [],
            /the probe "--help" is given twice, or already runs/,
        ],
        [{ command: 'tool', probes: ['serve'] }, ['--probe', 'serve'], /"serve" is given twice/],
        [
            { command: 'tool', accept: [{ check: 'colour', reason: 'r' }] },
            [],
            /"accept" names an unknown check "colour" \(available: closed-pipe/,
        ],
        [
            {
                command: 'tool',
                probes: ['serve'],
                accept: [{ check: 'color', probe: 'serv', reason: 'r' }],
            },
            [],
            /"accept" names "serv", which isn't a probe of this run \("--version", "--help", "serve"\)/,
        ],
        [
            { command: 'tool', accept: [{ check: 'color', probe: [], reason: 'r' }] },
            [],
            /"accept" names the bare command, which isn't a probe/,
        ],
    ])('rejects %j with %j', (config, argv, message) => {
        expect(() => plan(config, argv)).toThrow(message);
    });
});

describe('planFromArgs', () => {
    it('is null without a command, and marks the --bare probe', () => {
        expect(planFromArgs(parseArgs(['--strict']))).toBeNull();
        expect(planFromArgs(parseArgs(['--bare', '--', 'tool']))?.probes).toEqual([
            { args: [], own: true, bare: true },
        ]);
        expect(planFromArgs(parseArgs(['--', 'tool', 'serve']))?.probes).toEqual([
            { args: ['serve'], own: true },
        ]);
    });
});

const result = (check: string, verdict: Verdict, ...args: string[]): Result => ({
    check,
    invocation: ['node', './cli.js', ...args],
    verdict,
    reason: `reason for ${verdict}`,
});

describe('applyAccepts', () => {
    const plan = planFromConfig(
        parse({
            command: 'node ./cli.js',
            probes: ['serve', 'watch'],
            accept: [
                { check: 'ctrl-c', probe: 'serve', reason: 'exits 0 on purpose' },
                { check: 'sigterm', reason: 'npm wrapper' },
                { check: 'color', probe: '--help', reason: 'fixed since' },
                { check: 'write-error', reason: 'only on Linux' },
            ],
        }),
        'c.json',
        parseArgs([])
    );

    it('marks only failures and warnings of the named check and probe', () => {
        const { results } = applyAccepts(
            [
                result('ctrl-c', 'warn', 'serve'),
                result('ctrl-c', 'warn', 'watch'),
                result('ctrl-c', 'pass', 'serve'),
                result('sigterm', 'warn', 'serve'),
                result('sigterm', 'fail', 'watch'),
                result('stdin', 'fail', 'serve'),
            ],
            plan
        );
        expect(results.map((r) => r.accepted?.reason)).toEqual([
            'exits 0 on purpose',
            undefined,
            undefined,
            'npm wrapper',
            'npm wrapper',
            undefined,
        ]);
        expect(results.map((r) => r.verdict)).toEqual([
            'warn',
            'warn',
            'pass',
            'warn',
            'fail',
            'fail',
        ]);
    });

    it('calls a finding stale only once its results all pass', () => {
        const { stale } = applyAccepts(
            [
                result('ctrl-c', 'warn', 'serve'),
                result('color', 'pass', '--help'),
                result('color', 'fail', '--version'),
                result('write-error', 'skip', '--help'),
                result('write-error', 'pass', '--version'),
            ],
            plan
        );
        // sigterm didn't run and write-error was partly skipped: nothing is known about them.
        expect(stale.map((a) => a.check)).toEqual(['color']);
    });
});

describe('an accepted result', () => {
    const results: Result[] = [
        { ...result('ctrl-c', 'fail', 'serve'), accepted: { reason: 'known <b> & tracked' } },
        { ...result('ctrl-c', 'warn', 'watch'), accepted: { reason: 'on purpose' } },
        result('ctrl-c', 'pass', 'build'),
    ];
    const report = (strict: boolean): RenderReport => ({
        version: '9.9.9',
        command: 'node',
        checks: ['ctrl-c'],
        strict,
        results,
    });

    it("doesn't count toward the exit code, even with --strict", () => {
        expect(exitCodeFor(results)).toBe(0);
        expect(exitCodeFor(results, true)).toBe(0);
        expect(exitCodeFor([...results, result('ctrl-c', 'warn', 'x')], true)).toBe(1);
        expect(exitCodeFor([...results, result('ctrl-c', 'fail', 'x')])).toBe(1);
    });

    it('keeps its verdict in the human report, with the reason under it', () => {
        const text = FORMATS.human(report(true), { color: false });
        expect(text).toMatch(
            /FAIL {3}node \.\/cli\.js serve {2}reason for fail\n +accepted: known <b> & tracked\n/
        );
        expect(text).toMatch(
            /1 failed, 1 warned, 1 passed, 0 skipped \(--strict: warnings fail\) \(2 accepted in the config\)\n$/
        );
    });

    it('is in the JSON report as a field, and the summary still counts verdicts only', () => {
        // Synthetic results have no details, so the schema is checked on real runs below.
        const json = JSON.parse(FORMATS.json(report(false), { color: false })) as Report;
        expect(json.summary).toEqual({ pass: 1, fail: 1, warn: 1, skip: 0, error: 0, info: 0 });
        expect(json.results.map((r) => r.accepted)).toEqual([
            { reason: 'known <b> & tracked' },
            { reason: 'on purpose' },
            undefined,
        ]);
        expect(json.results[0]?.details).toEqual({});
    });

    it('is not bold in Markdown, and says why', () => {
        const text = FORMATS.markdown(report(true), { color: false });
        expect(text).toContain('| FAIL |');
        expect(text).toContain('| WARN |');
        expect(text).not.toContain('**');
        expect(text).toContain('reason for fail<br>Accepted: known \\<b\\> \\& tracked |');
    });

    it('passes in JUnit, with the verdict and the reason in its output', () => {
        const text = FORMATS.junit(report(true), { color: false });
        const parsed = new XMLParser({ ignoreAttributes: false }).parse(text) as {
            testsuites: {
                '@_failures': string;
                testsuite: { testcase: { 'system-out': string }[] };
            };
        };
        expect(parsed.testsuites['@_failures']).toBe('0');
        expect(text).not.toContain('<failure');
        expect(parsed.testsuites.testsuite.testcase[0]?.['system-out']).toBe(
            'FAIL: reason for fail\nAccepted: known <b> & tracked'
        );
    });
});

describe('a config file', () => {
    const exitZero = fixture('ctrl-c/exit-0');
    const json = async (argv: string[]): Promise<{ status: number | null; report: Report }> => {
        const r = await cliprobe(['--json', ...argv]);
        const report = JSON.parse(r.stdout) as Report;
        assertValidReport(report);
        return { status: r.status, report };
    };

    it('names the program and its probes, and an accepted warning passes --strict', async () => {
        const path = configFile({
            command: [node, exitZero],
            probes: ['serve'],
            checks: ['ctrl-c'],
            strict: true,
            accept: [{ check: 'ctrl-c', probe: 'serve', reason: 'exits 0 on purpose' }],
        });
        const { status, report } = await json(['--config', path]);
        expect(status).toBe(0);
        expect(report.command).toBe(node);
        expect(report.summary).toMatchObject({ warn: 1, fail: 0 });
        expect(report.results).toHaveLength(1);
        expect(report.results[0]).toMatchObject({
            invocation: [node, exitZero, 'serve'],
            verdict: 'warn',
            accepted: { reason: 'exits 0 on purpose' },
        });
        // Without the accept, the same run fails.
        const strict = configFile({
            command: [node, exitZero],
            probes: ['serve'],
            checks: ['ctrl-c'],
        });
        expect((await cliprobe(['--strict', `--config=${strict}`])).status).toBe(1);
    });

    it('names the program in the skips of checks that need a probe', async () => {
        const path = configFile({
            command: [node, fixture('baseline/conventional')],
            checks: ['ctrl-c', 'sigterm', 'control-chars'],
        });
        const { report } = await json(['--config', path]);
        expect(report.results.map((r) => [r.verdict, r.invocation])).toEqual([
            ['skip', [node, fixture('baseline/conventional')]],
            ['skip', [node, fixture('baseline/conventional')]],
            ['skip', [node, fixture('baseline/conventional')]],
        ]);
    });

    it('gives the info checks the program, not the interpreter', async () => {
        const script = fixture('baseline/conventional');
        const path = configFile({ command: [node, script], checks: ['baseline', 'startup'] });
        const { report } = await json(['--config', path]);
        // startup runs first, on --version; then baseline's three.
        expect(report.results.map((r) => r.invocation.slice(2))).toEqual([
            ['--version'],
            ['--version'],
            ['--help'],
            ['--cliprobe-unknown-flag'],
        ]);
        expect(report.results.every((r) => r.invocation[1] === script)).toBe(true);
        expect(report.results[1]?.reason).toBe('printed one line to stdout');
    });

    it('treats the program alone as the bare probe', async () => {
        const path = configFile({
            command: [node, fixture('ctrl-c/silent-repl').replace(/\.mjs$/, '')],
            bare: true,
            checks: ['ctrl-c'],
        });
        const { report } = await json(['--config', path]);
        expect(report.results[0]).toMatchObject({ verdict: 'skip' });
        expect(report.results[0]?.reason).toMatch(/as a REPL does/);
    });

    it('notes an accepted finding that passed, on stderr', async () => {
        const path = configFile({
            command: [node, fixture('ctrl-c/exit-130')],
            probes: ['serve'],
            checks: ['ctrl-c'],
            accept: [{ check: 'ctrl-c', probe: 'serve', reason: 'was broken once' }],
        });
        const r = await cliprobe(['--json', '--config', path]);
        expect(r.status).toBe(0);
        expect(r.stderr).toBe(
            `cliprobe: ${path} accepts ctrl-c for "serve", which passed: remove it from "accept"\n`
        );
        assertValidReport(JSON.parse(r.stdout));
    });

    it('is read from the current directory when no command is given', async () => {
        const cwd = mkdtempSync(join(dir, 'project-'));
        writeFileSync(
            join(cwd, CONFIG_FILE),
            JSON.stringify({ command: [node, exitZero], probes: ['serve'], checks: ['ctrl-c'] })
        );
        const found = await cliprobe(['--strict'], cwd);
        expect(found.status).toBe(1);
        expect(found.stdout).toMatch(/^cliprobe \S+: ctrl-c check for /);
        // A command on the command line is a different run: the file is left alone.
        const other = await cliprobe(['--check', 'closed-pipe', '--', 'printf', 'hi'], cwd);
        expect(other.status).toBe(0);
        expect(other.stdout).toMatch(/closed-pipe check for printf/);
    });

    it.each([
        [
            ['--config', join(dir, 'missing.json')],
            /cannot read the config file .*missing\.json: no such file/,
        ],
        [['--config', dir], /cannot read the config file/],
        [['--config'], /--config needs a file path/],
        [['--config', 'c.json', '--', 'tool'], /--config names the command to probe/],
    ])('exits 2 for %j', async (argv, message) => {
        const r = await cliprobe(argv);
        expect(r.status).toBe(2);
        expect(r.stderr).toMatch(message);
        expect(r.stdout).toBe('');
    });

    it('exits 2 for a file with a mistake, naming the file, and escapes its text', async () => {
        const ESC = String.fromCharCode(0x1b);
        const path = configFile({ command: 'tool', [`${ESC}[2J`]: 1 });
        const r = await cliprobe(['--config', path]);
        expect(r.status).toBe(2);
        expect(r.stderr).toContain(`${path}: unknown key "\\x1b[2J"`);
        expect(r.stderr).not.toContain(ESC);
    });

    it('says where it looked when there is neither a command nor a file', async () => {
        const r = await cliprobe(['--strict'], mkdtempSync(join(dir, 'empty-')));
        expect(r.status).toBe(2);
        expect(r.stderr).toMatch(
            /no command given, and no cliprobe\.config\.json in this directory/
        );
    });
});
