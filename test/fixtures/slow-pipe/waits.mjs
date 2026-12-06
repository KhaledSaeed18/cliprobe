// The other fix: exit from the write's callback, once it is flushed.
process.stdout.write('line of output\n'.repeat(20000), () => process.exit(0));
