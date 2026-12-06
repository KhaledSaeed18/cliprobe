import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHECKS } from '../src/checks/index.ts';

interface Package {
    name: string;
    version: string;
    bins: string[];
}
interface Run {
    package: string;
    version: string;
    command: string;
    exit: number | null;
    problem?: string;
    /** The arguments of a listed invocation; absent in the top 100, probed with none of their own. */
    args?: string[];
    results?: { check: string; args: string[]; verdict: string; reason?: string }[];
}
interface WatchProbe {
    package: string;
    command: string;
    args: string[];
}

const read = <T>(file: string): T =>
    JSON.parse(readFileSync(new URL(`../census/${file}`, import.meta.url), 'utf8')) as T;

const list = read<{ source: string; pinned: string; packages: Package[] }>('packages.json');
const census = read<{ cliprobe: string; list: { pinned: string }; packages: number; runs: Run[] }>(
    'results/top-100.json'
);
const watchList = read<{
    pinned: string;
    packages: Omit<Package, 'bins'>[];
    probes: WatchProbe[];
}>('watch/list.json');
const watch = read<{ list: { pinned: string }; packages: number; runs: Run[] }>(
    'results/watch.json'
);
const commands = list.packages.flatMap((p) => p.bins.map((bin) => `${p.name}@${p.version} ${bin}`));

describe('census/packages.json', () => {
    it('pins 100 packages to exact versions, each with a command of its own', () => {
        expect(list.packages).toHaveLength(100);
        expect(new Set(list.packages.map((p) => p.name)).size).toBe(100);
        for (const p of list.packages) {
            expect(p.version).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/);
            expect(p.bins.length).toBeGreaterThan(0);
        }
        const bins = list.packages.flatMap((p) => p.bins);
        expect(new Set(bins).size).toBe(bins.length);
        expect(list.pinned).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
});

describe('census/results/top-100.json', () => {
    it('is a run of exactly the pinned list, so the numbers match the versions', () => {
        expect(census.list.pinned).toBe(list.pinned);
        expect(census.packages).toBe(list.packages.length);
        expect(census.runs.map((r) => `${r.package}@${r.version} ${r.command}`)).toEqual(commands);
    });

    it('has a verdict from every default check for each command that ran', () => {
        const defaults = CHECKS.filter((c) => c.kind === 'check').map((c) => c.name);
        for (const run of census.runs) {
            if (run.problem !== undefined) continue;
            expect([...new Set(run.results?.map((r) => r.check))]).toEqual(defaults);
        }
    });

    it('explains every failure and warning', () => {
        const findings = census.runs
            .flatMap((run) => run.results ?? [])
            .filter((r) => r.verdict === 'fail' || r.verdict === 'warn');
        expect(findings.length).toBeGreaterThan(0);
        expect(findings.every((r) => typeof r.reason === 'string' && r.reason !== '')).toBe(true);
    });
});

describe('census/watch/list.json', () => {
    it('pins every package and lists each invocation once, from a pinned package', () => {
        const names = watchList.packages.map((p) => p.name);
        expect(new Set(names).size).toBe(names.length);
        for (const p of watchList.packages) {
            expect(p.version).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/);
        }
        const invocations = watchList.probes.map((p) => [p.command, ...p.args].join(' '));
        expect(new Set(invocations).size).toBe(invocations.length);
        expect(watchList.probes.every((p) => names.includes(p.package))).toBe(true);
        expect(watchList.pinned).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
});

describe('census/results/watch.json', () => {
    it('is a run of exactly the listed invocations', () => {
        expect(watch.list.pinned).toBe(watchList.pinned);
        expect(watch.packages).toBe(watchList.packages.length);
        expect(watch.runs.map((r) => [r.command, ...(r.args ?? [])])).toEqual(
            watchList.probes.map((p) => [p.command, ...p.args])
        );
    });

    it('has a verdict from every default check for each invocation that ran', () => {
        const defaults = CHECKS.filter((c) => c.kind === 'check').map((c) => c.name);
        for (const run of watch.runs) {
            if (run.problem !== undefined) continue;
            expect([...new Set(run.results?.map((r) => r.check))]).toEqual(defaults);
        }
    });
});
