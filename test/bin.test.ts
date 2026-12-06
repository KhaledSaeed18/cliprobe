import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CHECKS } from '../src/checks/index.ts';
import { cliprobeBin, fixture, ROOT } from './helpers/cli.ts';

// Everything else runs the CLI in-process; these run the built, published file
// as a real process, for what only a real process shows.
const pkg = JSON.parse(readFileSync(`${ROOT}/package.json`, 'utf8')) as { version: string };
const node = process.execPath;

describe('the built cliprobe', () => {
    it('prints the package version', () => {
        const r = cliprobeBin(['--version']);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(`${pkg.version}\n`);
    });

    it('lists every check in --help', () => {
        const r = cliprobeBin(['--help']);
        expect(r.status).toBe(0);
        for (const check of CHECKS) expect(r.stdout).toContain(`  ${check.name}`);
    });

    it('exits 0 when nothing fails, 1 when a check fails, 2 on a usage error', () => {
        expect(cliprobeBin(['--check', 'closed-pipe', '--', 'printf', 'x']).status).toBe(0);
        expect(cliprobeBin(['--check', 'closed-pipe', '--', node, fixture('crash')]).status).toBe(
            1
        );
        expect(cliprobeBin(['--bogus']).status).toBe(2);
    });

    it('rejects a --timeout that setTimeout would overflow, before running anything', () => {
        const r = cliprobeBin([
            '--timeout',
            '2147483648',
            '--check',
            'closed-pipe',
            '--',
            'sleep',
            '3',
        ]);
        expect(r.status).toBe(2);
        expect(r.stderr).toMatch(
            /^cliprobe: --timeout needs a whole number of milliseconds from 1 to 2147483647/
        );
        expect(r.stderr).not.toContain('TimeoutOverflowWarning');
        expect(r.stdout).toBe('');
    });

    it('rejects -o followed by another option instead of writing a file named after it', () => {
        const cwd = mkdtempSync(join(tmpdir(), 'cliprobe-bin-'));
        try {
            const r = cliprobeBin(
                ['-o', '--strict', '--check', 'closed-pipe', '--', 'printf', 'x'],
                cwd
            );
            expect(r.status).toBe(2);
            expect(r.stderr).toMatch(/^cliprobe: -o needs a file path, got option "--strict"/);
            expect(readdirSync(cwd)).toEqual([]);
        } finally {
            rmSync(cwd, { recursive: true, force: true });
        }
    });

    it('probes each --probe after the defaults, in one report', () => {
        const r = cliprobeBin([
            '--check',
            'closed-pipe',
            '--probe',
            `'${fixture('crash')}'`,
            '--',
            node,
        ]);
        expect(r.status).toBe(1);
        expect(r.stdout).toMatch(/PASS +\S+ --version/);
        expect(r.stdout).toMatch(/PASS +\S+ --help/);
        expect(r.stdout).toMatch(/FAIL +\S+ \S+crash\.mjs/);
    });

    it('prints no color when stdout is not a terminal', () => {
        const r = cliprobeBin(['--check', 'closed-pipe', '--', node, fixture('crash')]);
        expect(r.stdout).toMatch(/^ {2}FAIL /m);
        expect(r.stdout).not.toContain('\u001b');
    });
});

// The package as a project that depends on it sees it: resolved by name through
// "exports", from a directory of its own.
describe('the built package', () => {
    const consumer = mkdtempSync(join(tmpdir(), 'cliprobe-consumer-'));
    mkdirSync(join(consumer, 'node_modules'));
    symlinkSync(ROOT, join(consumer, 'node_modules', 'cliprobe'), 'dir');
    writeFileSync(join(consumer, 'package.json'), '{ "type": "module" }\n');
    afterAll(() => rmSync(consumer, { recursive: true, force: true }));

    const script = `
        const report = await probe([process.execPath, ${JSON.stringify(fixture('crash'))}], {
            bare: true,
            checks: ['closed-pipe'],
        });
        console.log(JSON.stringify({
            version,
            verdict: report.results[0].verdict,
            exit: exitCode(report),
            failing: failing(report).length,
            human: formatReport(report).split('\\n')[0],
        }));`;
    const expected = {
        version: pkg.version,
        verdict: 'fail',
        exit: 1,
        failing: 1,
        human: `cliprobe ${pkg.version}: closed-pipe check for ${node}`,
    };
    const names = 'probe, exitCode, failing, formatReport, version';

    it('points its exports at files it ships', () => {
        const manifest = JSON.parse(readFileSync(`${ROOT}/package.json`, 'utf8')) as {
            files: string[];
            types: string;
            exports: { '.': { types: string; default: string } };
        };
        expect(manifest.exports['.']).toEqual({
            types: './dist/index.d.ts',
            default: './dist/index.js',
        });
        expect(manifest.types).toBe('./dist/index.d.ts');
        expect(manifest.files).toContain('dist');
        expect(existsSync(`${ROOT}/dist/index.js`)).toBe(true);
        expect(existsSync(`${ROOT}/dist/index.d.ts`)).toBe(true);
    });

    it('runs a probe when imported by name', () => {
        writeFileSync(join(consumer, 'use.mjs'), `import { ${names} } from 'cliprobe';${script}`);
        const r = spawnSync(node, ['use.mjs'], { cwd: consumer, encoding: 'utf8' });
        expect(r.stderr).toBe('');
        expect(JSON.parse(r.stdout)).toEqual(expected);
    });

    it('can be required from CommonJS too', () => {
        writeFileSync(
            join(consumer, 'use.cjs'),
            `const { ${names} } = require('cliprobe');(async () => {${script}})();`
        );
        const r = spawnSync(node, ['use.cjs'], { cwd: consumer, encoding: 'utf8' });
        expect(r.stderr).toBe('');
        expect(JSON.parse(r.stdout)).toEqual(expected);
    });

    it('does nothing on import: no output, no handlers, and the process ends', () => {
        writeFileSync(
            join(consumer, 'idle.mjs'),
            `import 'cliprobe';
            const signals = ['SIGINT', 'SIGTERM', 'SIGHUP', 'exit'];
            console.log(JSON.stringify(signals.map((s) => process.listenerCount(s))));`
        );
        const r = spawnSync(node, ['idle.mjs'], { cwd: consumer, encoding: 'utf8' });
        expect(r.status).toBe(0);
        expect(r.stderr).toBe('');
        expect(r.stdout).toBe('[0,0,0,0]\n');
    });

    it('type-checks in a strict project that has no @types/node', () => {
        writeFileSync(
            join(consumer, 'use.ts'),
            `import { type CheckName, failing, probe, type Report, type ReportResult } from 'cliprobe';

            export async function check(): Promise<number> {
                const report: Report = await probe(['tool', './cli.js'], {
                    probes: ['serve --port 0', ['scan', '{fixture}']],
                    checks: ['ctrl-c', 'closed-pipe'],
                    strict: true,
                    accept: [{ check: 'ctrl-c', probe: 'serve --port 0', reason: 'on purpose' }],
                });
                const names: CheckName[] = report.checks;
                const left: string[] = report.results.flatMap((r: ReportResult) =>
                    r.check === 'ctrl-c' ? r.details.leftRunning : []
                );
                // @ts-expect-error an unknown check name is a type error
                await probe('tool', { checks: ['colour'] });
                // @ts-expect-error details belong to the check that was narrowed to
                report.results.filter((r) => r.check === 'stdin').map((r) => r.details.leftRunning);
                return failing(report).length + names.length + left.length;
            }
`
        );
        const tsc = join(ROOT, 'node_modules', '.bin', 'tsc');
        const r = spawnSync(
            tsc,
            [
                '--noEmit',
                '--strict',
                '--exactOptionalPropertyTypes',
                '--module',
                'nodenext',
                '--target',
                'es2023',
                '--types',
                '',
                'use.ts',
            ],
            { cwd: consumer, encoding: 'utf8' }
        );
        expect(r.stdout + r.stderr).toBe('');
        expect(r.status).toBe(0);
    });
});
