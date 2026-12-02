// Swallows a failed write to stdout, then waits forever, as for a reply that never comes.
process.stdout.on('error', () => setInterval(() => {}, 1000));
process.stdout.write('hello\n');
