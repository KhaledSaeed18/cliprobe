// A different amount of output on every run.
const lines = 6000 + (process.pid % 1000) + Number(process.hrtime.bigint() % 1000n);
process.stdout.write('line of output\n'.repeat(lines));
