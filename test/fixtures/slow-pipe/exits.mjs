// Exits while most of its output is still waiting for the pipe.
process.stdout.write('line of output\n'.repeat(20000));
process.exit(0);
