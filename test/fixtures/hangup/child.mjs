// Starts a child in its own process group, which the terminal's SIGHUP also reaches.
import { spawn } from 'node:child_process';

spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000) // hangup-child'], {
    stdio: 'ignore',
});
setInterval(() => {}, 1000);
