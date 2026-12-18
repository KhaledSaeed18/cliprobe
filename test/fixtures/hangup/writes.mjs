// Handles SIGHUP by restarting and saying so, as nodemon does. On Linux writing to the closed
// terminal fails (EIO), which ends the program; on macOS the write is lost and it runs on.
process.on('SIGHUP', () => process.stdout.write('restarting\n'));
setInterval(() => {}, 1000);
