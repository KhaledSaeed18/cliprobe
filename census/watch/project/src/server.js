// A server that keeps running and logs one line, as most do.
const http = require('node:http');

const server = http.createServer((request, response) => {
    response.end('ok\n');
});
server.listen(0, '127.0.0.1', () => {
    // console.log, as most servers log: it drops a failed write, where a raw
    // process.stdout.write would crash this server itself on a closed pipe.
    // oxlint-disable-next-line no-console
    console.log(`listening on http://127.0.0.1:${server.address().port}`);
});
