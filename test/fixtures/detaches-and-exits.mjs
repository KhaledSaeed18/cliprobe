// Starts a child in a session of its own and exits at once, before cliprobe
// takes its first snapshot of the processes the program started.
import { spawn } from 'node:child_process';

spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000) // run-quick-detached'], {
    stdio: 'ignore',
    detached: true,
}).unref();
process.stdout.write('started\n');
