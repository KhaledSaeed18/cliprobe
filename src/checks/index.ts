import type { Check } from '../core/types.ts';
import { baselineCheck } from './baseline.ts';
import { closedPipeCheck } from './closed-pipe.ts';
import { colorCheck } from './color.ts';
import { controlCharsCheck } from './control-chars.ts';
import { ctrlCCheck } from './ctrl-c.ts';
import { hangupCheck } from './hangup.ts';
import { pipeEscapesCheck } from './pipe-escapes.ts';
import { restoreCheck } from './restore.ts';
import { sigtermCheck } from './sigterm.ts';
import { slowPipeCheck } from './slow-pipe.ts';
import { startupCheck } from './startup.ts';
import { stdinCheckDefinition } from './stdin.ts';
import { writeErrorCheck } from './write-error.ts';

/** The name of every check, in the order they run and are reported. */
export const CHECK_NAMES = [
    'closed-pipe',
    'write-error',
    'slow-pipe',
    'color',
    'pipe-escapes',
    'stdin',
    'ctrl-c',
    'sigterm',
    'hangup',
    'restore',
    'control-chars',
    'startup',
    'baseline',
] as const;

export type CheckName = (typeof CHECK_NAMES)[number];

/** Every check, in the order they run and are reported. */
export const CHECKS: readonly Check[] = [
    closedPipeCheck,
    writeErrorCheck,
    slowPipeCheck,
    colorCheck,
    pipeEscapesCheck,
    stdinCheckDefinition,
    ctrlCCheck,
    sigtermCheck,
    hangupCheck,
    restoreCheck,
    controlCharsCheck,
    startupCheck,
    baselineCheck,
];

export interface Selection {
    checks: Check[];
    /** Names, from either list, that match no check. */
    unknown: string[];
}

/**
 * Picks checks by name, keeping registry order, then leaves out those in `skip`.
 * No names selects every check of kind "check": info checks only run when named,
 * because they never fail and baseline sends a flag the user did not ask for.
 */
export function selectChecks(names: readonly string[], skip: readonly string[] = []): Selection {
    const known = new Set(CHECKS.map((c) => c.name));
    const chosen =
        names.length === 0
            ? CHECKS.filter((c) => c.kind === 'check')
            : CHECKS.filter((c) => names.includes(c.name));
    return {
        checks: chosen.filter((c) => !skip.includes(c.name)),
        unknown: [...new Set([...names, ...skip].filter((n) => !known.has(n)))],
    };
}
