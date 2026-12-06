// Less than a pipe holds: process.exit() loses nothing.
process.stdout.write('line of output\n'.repeat(100));
process.exit(0);
