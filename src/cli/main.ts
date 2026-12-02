#!/usr/bin/env node
// cliprobe: black-box tests a command-line program for terminal-edge bugs.
import { handleInterrupts } from '../core/interrupt.ts';
import { run } from './program.ts';

// cliprobe practises what it checks: a closed stdout ends it quietly, and any
// other failed write (a full disk) is reported, with exit 2, not a stack trace.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    process.stderr.write(`cliprobe: cannot write the report: ${error.message}\n`);
    process.exit(2);
});

// Ctrl-C, SIGTERM or SIGHUP stop the probe and remove the temporary files
// before cliprobe exits by the same signal: its probes run in their own process
// groups, so the signal never reaches them.
handleInterrupts();

process.exitCode = await run(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    color: process.stdout.isTTY && !process.env['NO_COLOR'],
    platform: process.platform,
});
