// Swallows SIGHUP and keeps running, as a server that reloads its config on it does.
process.on('SIGHUP', () => {});
setInterval(() => {}, 1000);
