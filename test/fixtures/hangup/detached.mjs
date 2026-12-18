// Starts a child in its own session, which the terminal's SIGHUP never reaches,
// then dies on SIGHUP without stopping it.
import { spawn } from 'node:child_process';

spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000) // hangup-detached'], {
    stdio: 'ignore',
    detached: true,
}).unref();
setInterval(() => {}, 1000);
