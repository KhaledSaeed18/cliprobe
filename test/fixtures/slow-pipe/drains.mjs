// The fix: set the exit code and let Node finish writing.
process.stdout.write('line of output\n'.repeat(20000));
process.exitCode = 0;
