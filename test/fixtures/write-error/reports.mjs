// Says why a write to stdout failed and exits 1, as GNU coreutils do.
process.stdout.on('error', (error) => {
    process.stderr.write(`reports: cannot write output: ${error.message}\n`);
    process.exit(1);
});
process.stdout.write('hello\n');
