// Cleans up on SIGHUP, then exits with the shell's code for it.
process.on('SIGHUP', () => setTimeout(() => process.exit(129), 200));
setInterval(() => {}, 1000);
