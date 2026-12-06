import { describe, expect, it } from 'vitest';
import type { Result, Verdict } from '../src/core/types.ts';
import {
    annotationLevel,
    commandData,
    commandProperty,
    formatGithub,
} from '../src/report/github.ts';
import type { Report } from '../src/report/types.ts';
import { cliprobe, fixture } from './helpers/cli.ts';

const ESC = String.fromCharCode(0x1b);
const result = (verdict: Verdict, extra: Partial<Result> = {}): Result => ({
    check: 'ctrl-c',
    invocation: ['tool', 'serve'],
    verdict,
    reason: `reason for ${verdict}`,
    ...extra,
});
const report = (results: Result[], strict = false): Report => ({
    version: '9.9.9',
    command: 'tool',
    checks: ['ctrl-c'],
    strict,
    results,
});
/** The lines after the human report: the workflow commands. */
const annotations = (text: string): string[] => {
    const lines = text.trimEnd().split('\n');
    const token = /^::stop-commands::(.+)$/.exec(lines[0] ?? '')?.[1] ?? '';
    return lines.slice(lines.indexOf(`::${token}::`) + 1);
};

describe('workflow command escaping', () => {
    it('keeps a message on one line and a property inside its field', () => {
        expect(commandData('50% done\r\nnext')).toBe('50%25 done%0D%0Anext');
        expect(commandProperty('a: b, c\n%')).toBe('a%3A b%2C c%0A%25');
    });
});

describe('annotationLevel', () => {
    it.each<[Verdict, boolean, ReturnType<typeof annotationLevel>]>([
        ['fail', false, 'error'],
        ['error', false, 'error'],
        ['warn', false, 'warning'],
        ['warn', true, 'error'],
        ['pass', true, null],
        ['skip', true, null],
        ['info', true, null],
    ])('%s with strict %s is %s', (verdict, strict, level) => {
        expect(annotationLevel(result(verdict), strict)).toBe(level);
    });

    it('is a notice for an accepted finding, even with strict', () => {
        const accepted = { accepted: { reason: 'known' } };
        expect(annotationLevel(result('fail', accepted), true)).toBe('notice');
        expect(annotationLevel(result('warn', accepted), true)).toBe('notice');
    });
});

describe('formatGithub', () => {
    it('prints the human report with commands stopped, then one annotation per finding', () => {
        const text = formatGithub(
            report([
                result('fail', { evidence: 'Error: boom' }),
                result('warn'),
                result('pass'),
                result('skip'),
                result('warn', { accepted: { reason: 'on purpose' } }),
            ])
        );
        const lines = text.split('\n');
        const token = /^::stop-commands::([0-9a-f-]{36})$/.exec(lines[0] ?? '')?.[1];
        expect(token).toBeDefined();
        const end = lines.indexOf(`::${token}::`);
        expect(lines.slice(1, end).join('\n')).toContain('1 failed, 2 warned, 1 passed, 1 skipped');
        expect(lines.slice(1, end).join('\n')).toMatch(
            /^cliprobe 9\.9\.9: ctrl-c check for tool\n/
        );
        expect(annotations(text)).toEqual([
            '::error title=cliprobe ctrl-c%3A tool serve::reason for fail%0AError: boom',
            '::warning title=cliprobe ctrl-c%3A tool serve::reason for warn',
            '::notice title=cliprobe ctrl-c%3A tool serve::reason for warn%0Aaccepted: on purpose',
        ]);
        expect(text.endsWith('\n')).toBe(true);
    });

    it('uses a new token every time, so a program cannot learn it', () => {
        const tokens = [1, 2].map(() => formatGithub(report([])).split('\n')[0]);
        expect(tokens[0]).not.toBe(tokens[1]);
    });

    it("can't be made to run a workflow command by the program under test", () => {
        const text = formatGithub(
            report([
                result('fail', {
                    invocation: ['tool', '::error::from-args', 'a,b:c'],
                    reason: `first\n::set-output name=x::from-reason`,
                    evidence: `::add-mask::from-evidence${ESC}[2J\n::notice::second line`,
                }),
            ])
        );
        const [only, ...rest] = annotations(text);
        expect(rest).toEqual([]);
        // One command, on one line: every line break and escape character is spelled out.
        expect(only).toBe(
            '::error title=cliprobe ctrl-c%3A tool %3A%3Aerror%3A%3Afrom-args a%2Cb%3Ac::' +
                'first\\x0a::set-output name=x::from-reason%0A' +
                '::add-mask::from-evidence\\x1b[2J\\x0a::notice::second line'
        );
        expect(text).not.toContain(ESC);
        // In the human part, the quoted text sits between stop-commands and its token.
        const lines = text.split('\n');
        const quoted = lines.findIndex((line) => line.trimStart().startsWith('::add-mask::'));
        expect(quoted).toBeGreaterThan(0);
        expect(quoted).toBeLessThan(
            lines.findIndex((line, i) => i > 0 && /^::[0-9a-f-]{36}::$/.test(line))
        );
    });
});

describe('--format github', () => {
    it('annotates a warning, and makes it an error with --strict', async () => {
        const args = ['--check', 'ctrl-c', '--', process.execPath, fixture('ctrl-c/exit-0')];
        const plain = await cliprobe(['--format', 'github', ...args]);
        expect(plain.status).toBe(0);
        expect(annotations(plain.stdout)).toHaveLength(1);
        expect(annotations(plain.stdout)[0]).toMatch(
            /^::warning title=cliprobe ctrl-c%3A .*exit-0\.mjs::exited 0 after Ctrl-C/
        );
        const strict = await cliprobe(['--format=github', '--strict', ...args]);
        expect(strict.status).toBe(1);
        expect(annotations(strict.stdout)[0]).toMatch(/^::error title=cliprobe ctrl-c%3A /);
    });

    it('prints no annotation when nothing was found', async () => {
        const r = await cliprobe([
            '--format',
            'github',
            '--check',
            'closed-pipe',
            '--',
            'printf',
            'hi',
        ]);
        expect(r.status).toBe(0);
        expect(annotations(r.stdout)).toEqual([]);
        expect(r.stdout).toMatch(/1 passed/);
    });
});
