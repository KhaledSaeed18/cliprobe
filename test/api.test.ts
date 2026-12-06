import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, expectTypeOf, it } from 'vitest';
import { CHECKS } from '../src/checks/index.ts';
import {
    CHECK_NAMES,
    CONFIG_FILE,
    exitCode,
    failing,
    FORMAT_NAMES,
    formatReport,
    probe,
    ProbeError,
    type ProbeOptions,
    readConfig,
    type Report,
    type ReportResult,
    version,
} from '../src/index.ts';
import { VERSION } from '../src/version.ts';
import { assertValidReport, cliprobe, fixture } from './helpers/cli.ts';

const node = process.execPath;
const exitZero = fixture('ctrl-c/exit-0');
const dir = mkdtempSync(join(tmpdir(), 'cliprobe-api-test-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** One fast probe: the ctrl-c check on a program that exits 0 on Ctrl-C, a warning. */
const warns = (options: ProbeOptions = {}): Promise<Report> =>
    probe([node, exitZero], {
        probes: ['serve'],
        defaultProbes: false,
        checks: ['ctrl-c'],
        ...options,
    });

/** What probe() rejects with. */
async function rejection(run: () => Promise<unknown>): Promise<ProbeError> {
    try {
        await run();
    } catch (error) {
        if (error instanceof ProbeError) return error;
        throw error;
    }
    throw new Error('probe() did not reject');
}

describe('probe()', () => {
    it('returns the report that --format json prints', async () => {
        const report = await probe([node, fixture('baseline/conventional')], {
            checks: ['closed-pipe', 'stdin'],
        });
        assertValidReport(report);
        expect(report).toMatchObject({
            tool: 'cliprobe',
            schemaVersion: 1,
            version: VERSION,
            command: node,
            checks: ['closed-pipe', 'stdin'],
            strict: false,
        });
        // Two probes, two checks, and a summary that counts exactly the results.
        expect(report.results).toHaveLength(4);
        const counts = { pass: 0, fail: 0, warn: 0, skip: 0, error: 0, info: 0 };
        for (const r of report.results) counts[r.verdict]++;
        expect(report.summary).toEqual(counts);
        const cli = await cliprobe([
            '--json',
            '--check',
            'closed-pipe,stdin',
            '--',
            node,
            fixture('baseline/conventional'),
        ]);
        // The same run through the CLI: one probe there, since args after the command are the probe.
        const fromCli = JSON.parse(cli.stdout) as Report;
        expect(Object.keys(report)).toEqual(Object.keys(fromCli));
        expect(Object.keys(report.results[0] ?? {})).toEqual(Object.keys(fromCli.results[0] ?? {}));
    });

    it('takes the program as a string or an array, and puts it before every probe', async () => {
        const script = fixture('baseline/conventional');
        const fromString = await probe(`'${node}' '${script}'`, { checks: ['closed-pipe'] });
        const fromArray = await probe([node, script], { checks: ['closed-pipe'] });
        const invocations = [
            [node, script, '--version'],
            [node, script, '--help'],
        ];
        expect(fromString.results.map((r) => r.invocation)).toEqual(invocations);
        expect(fromArray.results.map((r) => r.invocation)).toEqual(invocations);
    });

    it('runs only the probes given when defaultProbes is false', async () => {
        const report = await warns();
        expect(report.results).toHaveLength(1);
        expect(report.results[0]).toMatchObject({
            check: 'ctrl-c',
            invocation: [node, exitZero, 'serve'],
            verdict: 'warn',
        });
    });

    it('probes the program alone with bare', async () => {
        const report = await probe([node, fixture('baseline/conventional')], {
            bare: true,
            checks: ['closed-pipe'],
        });
        expect(report.results.map((r) => r.invocation)).toEqual([
            [node, fixture('baseline/conventional')],
        ]);
    });

    it('plants the hostile file names for a probe with {fixture}', async () => {
        const report = await probe('ls', {
            probes: [['{fixture}']],
            defaultProbes: false,
            checks: ['control-chars'],
        });
        assertValidReport(report);
        expect(report.results[0]?.invocation).toEqual(['ls', '{fixture}']);
        expect(report.results[0]?.verdict).not.toBe('error');
    });

    it('never throws for a check that fails: that is a result', async () => {
        const report = await probe([node, fixture('crash')], {
            checks: ['closed-pipe'],
            bare: true,
        });
        expect(report.results[0]?.verdict).toBe('fail');
        expect(exitCode(report)).toBe(1);
    });

    it('registers one exit handler, however many probes run', async () => {
        await warns();
        const before = process.listenerCount('exit');
        await warns();
        expect(process.listenerCount('exit')).toBe(before);
        expect(before).toBeGreaterThan(0);
    });

    it.each<[string, () => Promise<unknown>, string, RegExp]>([
        [
            'a missing command',
            () => probe('cliprobe-no-such-command'),
            'COMMAND',
            /command not found/,
        ],
        ['an empty command', () => probe(''), 'USAGE', /probe\(\): "command" is empty/],
        [
            'an unknown option',
            () => probe('ls', { prob: [] } as ProbeOptions),
            'USAGE',
            /unknown key "prob"/,
        ],
        [
            'an unknown check',
            () => probe('ls', { checks: ['colour'] as unknown as ['color'] }),
            'USAGE',
            /unknown check "colour" \(available: closed-pipe/,
        ],
        [
            'a skip of everything',
            () => probe('ls', { checks: ['color'], skip: ['color'] }),
            'USAGE',
            /skip leaves no check/,
        ],
        [
            'a bad timeout',
            () => probe('ls', { timeout: 0 }),
            'USAGE',
            /"timeout" must be a whole number/,
        ],
        [
            'no probe at all',
            () => probe('ls', { defaultProbes: false }),
            'USAGE',
            /nothing to probe/,
        ],
        [
            'an accept without a reason',
            () => probe('ls', { accept: [{ check: 'color', reason: '' }] }),
            'USAGE',
            /"accept\[0\]" needs a "reason"/,
        ],
        [
            'an accept for a probe that does not run',
            () => probe('ls', { accept: [{ check: 'color', probe: 'serve', reason: 'r' }] }),
            'USAGE',
            /"accept" names "serve", which isn't a probe of this run/,
        ],
    ])('rejects %s with a ProbeError', async (_what, run, code, message) => {
        const error = await rejection(run);
        expect(error.name).toBe('ProbeError');
        expect(error.code).toBe(code);
        expect(error.message).toMatch(message);
    });
});

describe('failing() and exitCode()', () => {
    it('follow strict and accept, as the CLI exit code does', async () => {
        const plain = await warns();
        expect(failing(plain)).toEqual([]);
        expect(exitCode(plain)).toBe(0);

        const strict = await warns({ strict: true });
        expect(strict.strict).toBe(true);
        expect(failing(strict).map((r) => [r.check, r.verdict])).toEqual([['ctrl-c', 'warn']]);
        expect(exitCode(strict)).toBe(1);

        const accepted = await warns({
            strict: true,
            accept: [{ check: 'ctrl-c', probe: ['serve'], reason: 'exits 0 on purpose' }],
        });
        assertValidReport(accepted);
        expect(accepted.results[0]?.accepted).toEqual({ reason: 'exits 0 on purpose' });
        expect(failing(accepted)).toEqual([]);
        expect(exitCode(accepted)).toBe(0);
    });
});

describe('formatReport()', () => {
    it('renders every format the CLI has, human by default', async () => {
        const report = await warns();
        expect(formatReport(report)).toMatch(/^cliprobe \S+: ctrl-c check for /);
        expect(formatReport(report)).toMatch(/0 failed, 1 warned, 0 passed, 0 skipped\n$/);
        expect(formatReport(report, 'human', { color: true })).toContain('\x1b[33mWARN \x1b[0m');
        expect(formatReport(report)).not.toContain('\x1b[');
        expect(formatReport(report, 'markdown')).toContain('| ctrl-c | WARN |');
        expect(formatReport(report, 'junit')).toContain('<testsuite name="ctrl-c"');
        expect(formatReport(report, 'github')).toMatch(/\n::warning title=cliprobe ctrl-c%3A /);
        for (const format of FORMAT_NAMES) expect(formatReport(report, format)).not.toBe('');
    });

    it('gives back the same report through JSON', async () => {
        const report = await warns({ strict: true });
        expect(JSON.parse(formatReport(report, 'json'))).toEqual(report);
        const cli = await cliprobe([
            '--json',
            '--strict',
            '--check',
            'ctrl-c',
            '--probe',
            `'${exitZero}' serve`,
            '--',
            node,
            exitZero,
            'never-run',
        ]);
        // A report read back from the CLI's JSON formats too.
        const parsed = JSON.parse(cli.stdout) as Report;
        expect(formatReport(parsed)).toMatch(/\(--strict: warnings fail\)\n$/);
    });

    it('escapes what the program printed, as the CLI does', async () => {
        const report = await warns();
        const [result] = report.results;
        if (!result) throw new Error('no result');
        const ESC = String.fromCharCode(0x1b);
        const hostile: Report = {
            ...report,
            results: [{ ...result, reason: `cleared ${ESC}[2J`, evidence: `${ESC}]0;title` }],
        };
        for (const format of FORMAT_NAMES) expect(formatReport(hostile, format)).not.toContain(ESC);
    });

    it('rejects a format it does not have', () => {
        expect(() => formatReport({} as Report, 'xml' as 'json')).toThrow(
            /unknown format "xml" \(one of human, json, markdown, junit, github\)/
        );
    });
});

describe('readConfig()', () => {
    it('reads a config file into the arguments of probe()', async () => {
        const path = join(dir, 'ok.json');
        writeFileSync(
            path,
            JSON.stringify({
                command: [node, exitZero],
                probes: ['serve'],
                defaultProbes: false,
                checks: ['ctrl-c'],
                strict: true,
                accept: [{ check: 'ctrl-c', probe: 'serve', reason: 'on purpose' }],
            })
        );
        const config = readConfig(path);
        expect(config).toEqual({
            command: [node, exitZero],
            probes: [['serve']],
            bare: false,
            defaultProbes: false,
            checks: ['ctrl-c'],
            skip: [],
            strict: true,
            timeout: undefined,
            accept: [{ check: 'ctrl-c', probe: ['serve'], reason: 'on purpose' }],
        });
        const { command, ...options } = config;
        const report = await probe(command, options);
        expect(report.results[0]?.accepted).toEqual({ reason: 'on purpose' });
        expect(exitCode(report)).toBe(0);
    });

    it('reads cliprobe.config.json by default, and says when there is none', () => {
        expect(CONFIG_FILE).toBe('cliprobe.config.json');
        expect(() => readConfig(join(dir, 'missing.json'))).toThrow(/cannot read the config file/);
        expect(() => readConfig(join(dir, 'missing.json'))).toThrow(ProbeError);
    });

    it.each([
        [{ command: 'x', checks: ['colour'] }, /"checks" names an unknown check "colour"/],
        [{ command: 'x', skip: ['nope'] }, /"skip" names an unknown check "nope"/],
        [
            { command: 'x', accept: [{ check: 'nope', reason: 'r' }] },
            /"accept\[0\]\.check" names an unknown check "nope"/,
        ],
    ])('rejects a check name it does not know: %j', (config, message) => {
        const path = join(dir, 'bad.json');
        writeFileSync(path, JSON.stringify(config));
        expect(() => readConfig(path)).toThrow(message);
    });
});

describe('the exported names', () => {
    it('list every check in the registry, in order, and the package version', () => {
        expect([...CHECK_NAMES]).toEqual(CHECKS.map((c) => c.name));
        expect(version).toBe(VERSION);
    });

    it('type each result by its check, so details narrow', () => {
        const narrow = (result: ReportResult): void => {
            if (result.check === 'ctrl-c') {
                expectTypeOf(result.details.leftRunning).toEqualTypeOf<string[]>();
                expectTypeOf(result.details.exitedAfterMs).toEqualTypeOf<number | null>();
            }
            if (result.check === 'startup') {
                expectTypeOf(result.details.medianMs).toEqualTypeOf<number | null>();
            }
            expectTypeOf(result.verdict).toEqualTypeOf<
                'pass' | 'fail' | 'warn' | 'skip' | 'error' | 'info'
            >();
        };
        expect(narrow).toBeTypeOf('function');
        expectTypeOf(probe).returns.resolves.toEqualTypeOf<Report>();
        expectTypeOf<ProbeOptions['checks']>().toEqualTypeOf<
            readonly (typeof CHECK_NAMES)[number][] | undefined
        >();
    });
});
