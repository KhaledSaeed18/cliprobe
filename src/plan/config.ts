import { readFileSync } from 'node:fs';
import { shellSplit } from '../core/quote.ts';
import { MAX_TIMEOUT_MS } from '../core/run.ts';
import { UsageError } from './errors.ts';

/** The file `cliprobe` reads from the current directory when no command is given. */
export const CONFIG_FILE = 'cliprobe.config.json';

/** A failure or warning the project knows about and lets pass. */
export interface Accept {
    check: string;
    /** The probe's arguments, as written in `probes`; every probe when left out. */
    probe?: string[];
    /** Why it is accepted; shown in every report. */
    reason: string;
}

/** A project's cliprobe run, from its config file. Options on the command line add to it. */
export interface Config {
    /** The program: the command, then any arguments that belong to it (`node ./dist/cli.js`). */
    command: string[];
    /** Probes to add, each the arguments after the program. */
    probes: string[][];
    bare: boolean;
    /** Probe `--version` and `--help` too; off, only `probes` run (or the bare program). */
    defaultProbes: boolean;
    checks: string[];
    skip: string[];
    strict: boolean;
    timeout: number | undefined;
    accept: Accept[];
}

const KEYS: ReadonlySet<string> = new Set([
    '$schema',
    'command',
    'probes',
    'bare',
    'defaultProbes',
    'checks',
    'skip',
    'strict',
    'timeout',
    'accept',
]);
const ACCEPT_KEYS: ReadonlySet<string> = new Set(['check', 'probe', 'reason']);

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isStrings = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((v) => typeof v === 'string');

/** Reads a config file's text. Every problem is a usage error that names the key. */
export function parseConfig(text: string, path: string): Config {
    let json: unknown;
    try {
        // Some editors, mostly on Windows, start a UTF-8 file with a byte order mark.
        json = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        throw new UsageError(`${path}: not valid JSON (${why})`);
    }
    return validateConfig(json, path);
}

/**
 * Checks a config, from a file or from the options given to probe(), and fills in
 * what it leaves out. `where` starts every message: the file's path, or "probe()".
 */
export function validateConfig(json: unknown, where: string): Config {
    const bad = (message: string): UsageError => new UsageError(`${where}: ${message}`);
    if (!isObject(json)) throw bad('must hold a JSON object');
    const unknownKey = Object.keys(json).find((key) => !KEYS.has(key));
    if (unknownKey !== undefined) {
        throw bad(`unknown key "${unknownKey}" (known: ${[...KEYS].slice(1).join(', ')})`);
    }

    /** Arguments as a string, split like --probe, or as an array of strings, taken as they are. */
    const words = (value: unknown, key: string): string[] => {
        if (isStrings(value)) return value;
        if (typeof value !== 'string') {
            throw bad(`"${key}" must be a string or an array of strings`);
        }
        try {
            return shellSplit(value);
        } catch (error) {
            throw bad(`"${key}" ${error instanceof Error ? error.message : String(error)}`);
        }
    };
    const flag = (key: string, unset = false): boolean => {
        const value = json[key];
        if (value === undefined) return unset;
        if (typeof value !== 'boolean') throw bad(`"${key}" must be true or false`);
        return value;
    };
    const names = (key: string): string[] => {
        const value = json[key];
        if (value === undefined) return [];
        if (!isStrings(value)) throw bad(`"${key}" must be an array of check names`);
        return value;
    };
    const list = (key: string): unknown[] => {
        const value = json[key];
        if (value === undefined) return [];
        if (!Array.isArray(value)) throw bad(`"${key}" must be an array`);
        return value;
    };

    if (json['command'] === undefined) throw bad('needs a "command", the program to probe');
    const command = words(json['command'], 'command');
    if (command.length === 0 || command[0] === '') throw bad('"command" is empty');

    const probes = list('probes').map((probe, i) => {
        const args = words(probe, `probes[${i}]`);
        if (args.length === 0) {
            throw bad(`"probes[${i}]" is empty; use "bare": true for no arguments`);
        }
        return args;
    });

    const timeout = json['timeout'];
    if (
        timeout !== undefined &&
        (typeof timeout !== 'number' ||
            !Number.isInteger(timeout) ||
            timeout <= 0 ||
            timeout > MAX_TIMEOUT_MS)
    ) {
        throw bad(`"timeout" must be a whole number of milliseconds from 1 to ${MAX_TIMEOUT_MS}`);
    }

    const accept = list('accept').map((entry, i): Accept => {
        const key = `accept[${i}]`;
        if (!isObject(entry)) throw bad(`"${key}" must be an object with "check" and "reason"`);
        const extra = Object.keys(entry).find((k) => !ACCEPT_KEYS.has(k));
        if (extra !== undefined) throw bad(`"${key}" has an unknown key "${extra}"`);
        const { check, reason, probe } = entry;
        if (typeof check !== 'string' || check === '') throw bad(`"${key}" needs a "check" name`);
        if (typeof reason !== 'string' || reason.trim() === '') {
            throw bad(`"${key}" needs a "reason": say why the finding is accepted`);
        }
        return {
            check,
            reason,
            ...(probe === undefined ? {} : { probe: words(probe, `${key}.probe`) }),
        };
    });

    return {
        command,
        probes,
        bare: flag('bare'),
        defaultProbes: flag('defaultProbes', true),
        checks: names('checks'),
        skip: names('skip'),
        strict: flag('strict'),
        timeout,
        accept,
    };
}

/** Reads and parses a config file; a file that can't be read is a usage error too. */
export function loadConfig(path: string): Config {
    let text: string;
    try {
        text = readFileSync(path, 'utf8');
    } catch (error) {
        const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
        const why = missing ? 'no such file' : error instanceof Error ? error.message : '';
        throw new UsageError(`cannot read the config file ${path}: ${why}`);
    }
    return parseConfig(text, path);
}
