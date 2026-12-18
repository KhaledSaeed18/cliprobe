// Handles SIGHUP without exiting, but stops at the end of stdin, which a closed terminal brings.
process.on('SIGHUP', () => {});
process.stdin.on('end', () => process.exit(0)).resume();
setInterval(() => {}, 1000);
