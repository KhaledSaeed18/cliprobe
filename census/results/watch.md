# Census of watch and serve modes

cliprobe 1.11.0, 2026-12-06, Linux aarch64, Node.js 24.23.0, offline in a container.
49 packages, 46 invocations that keep running, each in the project in `census/watch/project`.
Written by `census/run.mjs`; the pinned versions are in `census/watch/list.json`.

| Check | Fail | Warn | Pass | Skip | Could not run |
| --- | --- | --- | --- | --- | --- |
| closed-pipe | 20 | 1 | 16 | 9 | 0 |
| write-error | 0 | 20 | 17 | 9 | 0 |
| slow-pipe | 0 | 0 | 0 | 46 | 0 |
| color | 6 | 1 | 1 | 38 | 0 |
| pipe-escapes | 4 | 0 | 39 | 3 | 0 |
| stdin | 0 | 0 | 1 | 45 | 0 |
| ctrl-c | 0 | 15 | 30 | 1 | 0 |
| sigterm | 0 | 1 | 44 | 1 | 0 |
| restore | 0 | 0 | 46 | 0 | 0 |
| control-chars | 0 | 0 | 0 | 46 | 0 |

## closed-pipe: 20 failed

| Command | Package | Result |
| --- | --- | --- |
| `vite build --watch` | vite@8.4.1 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/vite/dist/node/chunks/node.js:14768:26)` |
| `rolldown src/index.js --file out/rolldown.js --watch` | rolldown@1.4.0 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/rolldown/dist/shared/logger-Boq60GmA.mjs:396:42)` |
| `parcel index.html` | parcel@2.16.4 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@parcel/reporter-cli/lib/CLIReporter.js:7317:38)` |
| `parcel watch index.html` | parcel@2.16.4 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@parcel/reporter-cli/lib/CLIReporter.js:7317:38)` |
| `jest --watchAll --rootDir tests/jest` | jest@30.5.2 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@jest/core/build/index.js:4018:26)` |
| `mocha --watch tests/mocha` | mocha@12.0.3 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/mocha/lib/cli/watch-run.cjs:638:18)` |
| `vitest --watch --root tests/vitest` | vitest@5.1.2 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/vitest/dist/chunks/index.6pLw0FLK.js:8563:16)` |
| `live-server --no-browser` | live-server@1.2.2 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/live-server/index.js:380:13)` |
| `srvx src/srvx.mjs` | srvx@1.0.8 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/srvx/dist/cli.mjs:115:10)` |
| `run-p serve serve2` | npm-run-all2@9.1.0 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE` |
| `pm2-runtime src/server.js` | pm2@7.1.4 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/pm2/lib/Utility.js:147:23)` |
| `swc src -d out/swc --watch` | @swc/cli@0.8.2 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@swc/cli/lib/swc/dir.js:181:21)` |
| `babel src --out-dir out/babel --watch` | @babel/cli@8.1.5 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@babel/cli/lib/babel/index.js:43:13)` |
| `tsup src/index.js --watch --out-dir out/tsup` | tsup@9.0.0 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/tsup/dist/chunk-6IOGQ2V3.js:159:19)` |
| `tsdown src/index.js --watch -d out/tsdown` | tsdown@0.23.8 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/tsdown/dist/logger-CMU9unNR.mjs:45:42)` |
| `rspack serve` | @rspack/cli@2.3.6 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/@rspack/dev-middleware/dist/index.js:11238:39)` |
| `lite-server` | lite-server@2.6.1 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/eazy-logger/index.js:231:17)` |
| `sirv .` | sirv-cli@3.0.1 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/console-clear/index.js:4:17)` |
| `tsc-watch --onSuccess node src/index.js` | tsc-watch@7.2.1 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/tsc-watch/dist/lib/stdout-manipulator.js:57:13)` |
| `stylus -w src/style.styl -o out` | stylus@0.64.0 | crashed when stdout was closed, while a normal run kept running (exit 1)<br>`Error: write EPIPE (at /census/node_modules/stylus/bin/stylus:742:13)` |

## color: 6 failed

| Command | Package | Result |
| --- | --- | --- |
| `nodemon src/server.js` | nodemon@3.1.14 | printed color codes into a pipe<br>`stdout line 1: \x1b[33m[nodemon] 3.1.14\x1b[39m` |
| `vitest --watch --root tests/vitest` | vitest@5.1.2 | printed color codes into a pipe<br>`stdout line 2: \x1b[1m\x1b[30m\x1b[44m DEV \x1b[49m\x1b[39m\x1b[22m \x1b[34mv5.1.2 \x1b[39m\x1b[90m/census/project/tests/vitest\x1b[39m` |
| `live-server --no-browser` | live-server@1.2.2 | printed color codes into a pipe<br>`stdout line 1: \x1b[32mServing "/census/project" at http://127.0.0.1:8080\x1b[39m` |
| `ws` | local-web-server@5.4.2 | printed color codes into a pipe<br>`stdout line 1: Listening on \x1b[4mhttp://916d9a669b4e:8000\x1b[0m, \x1b[4mhttp://127.0.0.1:8000\x1b[0m` |
| `tsc-watch --onSuccess node src/index.js` | tsc-watch@7.2.1 | printed color codes into a pipe<br>`stdout line 3: 05:03:19 PM -\x1b[32m Found 0 errors. Watching for file changes.\x1b[39m` |
| `stylus -w src/style.styl -o out` | stylus@0.64.0 | printed color codes into a pipe<br>`stdout line 1:   \x1b[90mwatching\x1b[0m /census/node_modules/stylus/lib/functions/index.styl` |

## pipe-escapes: 4 failed

| Command | Package | Result |
| --- | --- | --- |
| `tsc --watch` | typescript@7.0.2 | printed terminal control codes into a pipe: line or screen erase and cursor movement<br>`stdout line 1: \x1b[2J\x1b[3J\x1b[H04:55:47 PM - Starting compilation in watch mode...` |
| `mocha --watch tests/mocha` | mocha@12.0.3 | printed terminal control codes into a pipe: terminal mode switch (such as hiding the cursor)<br>`stdout line 1: \x1b[?25l` |
| `sirv .` | sirv-cli@3.0.1 | printed terminal control codes into a pipe: cursor movement and line or screen erase<br>`stdout line 1: \x1b[H\x1b[2J` |
| `tsc-watch --onSuccess node src/index.js` | tsc-watch@7.2.1 | printed terminal control codes into a pipe: line or screen erase and cursor movement<br>`stdout line 1: \x1b[2J\x1b[3J\x1b[H05:03:22 PM - Starting compilation in watch mode...` |

## closed-pipe: 1 warned

| Command | Package | Result |
| --- | --- | --- |
| `eleventy --serve --input site` | @11ty/eleventy@3.1.8 | printed a write error when stdout was closed, and kept running<br>`[11ty] write EPIPE` |

## write-error: 20 warned

| Command | Package | Result |
| --- | --- | --- |
| `vite build --watch` | vite@8.4.1 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/vite/dist/node/chunks/node.js:14768:26)` |
| `rolldown src/index.js --file out/rolldown.js --watch` | rolldown@1.4.0 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/rolldown/dist/shared/logger-Boq60GmA.mjs:396:42)` |
| `parcel index.html` | parcel@2.16.4 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@parcel/reporter-cli/lib/CLIReporter.js:7317:38)` |
| `parcel watch index.html` | parcel@2.16.4 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@parcel/reporter-cli/lib/CLIReporter.js:7317:38)` |
| `jest --watchAll --rootDir tests/jest` | jest@30.5.2 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@jest/core/build/index.js:4018:26)` |
| `mocha --watch tests/mocha` | mocha@12.0.3 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/mocha/lib/cli/watch-run.cjs:638:18)` |
| `vitest --watch --root tests/vitest` | vitest@5.1.2 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/vitest/dist/chunks/index.6pLw0FLK.js:8563:16)` |
| `live-server --no-browser` | live-server@1.2.2 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/live-server/index.js:380:13)` |
| `srvx src/srvx.mjs` | srvx@1.0.8 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/srvx/dist/cli.mjs:115:10)` |
| `run-p serve serve2` | npm-run-all2@9.1.0 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write` |
| `pm2-runtime src/server.js` | pm2@7.1.4 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/pm2/lib/Utility.js:147:23)` |
| `swc src -d out/swc --watch` | @swc/cli@0.8.2 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@swc/cli/lib/swc/dir.js:181:21)` |
| `babel src --out-dir out/babel --watch` | @babel/cli@8.1.5 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@babel/cli/lib/babel/index.js:43:13)` |
| `tsup src/index.js --watch --out-dir out/tsup` | tsup@9.0.0 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/tsup/dist/chunk-6IOGQ2V3.js:159:19)` |
| `tsdown src/index.js --watch -d out/tsdown` | tsdown@0.23.8 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/tsdown/dist/logger-CMU9unNR.mjs:45:42)` |
| `rspack serve` | @rspack/cli@2.3.6 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/@rspack/dev-middleware/dist/index.js:11238:39)` |
| `lite-server` | lite-server@2.6.1 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/eazy-logger/index.js:231:17)` |
| `sirv .` | sirv-cli@3.0.1 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/console-clear/index.js:4:17)` |
| `tsc-watch --onSuccess node src/index.js` | tsc-watch@7.2.1 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/tsc-watch/dist/lib/stdout-manipulator.js:57:13)` |
| `stylus -w src/style.styl -o out` | stylus@0.64.0 | crashed with a stack trace when a write to stdout failed<br>`Error: ENOSPC: no space left on device, write (at /census/node_modules/stylus/bin/stylus:742:13)` |

## color: 1 warned

| Command | Package | Result |
| --- | --- | --- |
| `rollup src/index.js --file out/rollup.js --watch` | rollup@4.70.0 | printed color codes to stderr when it was a pipe<br>`stderr line 1: \x1b[4mrollup v4.70.0\x1b[24m` |

## ctrl-c: 15 warned

| Command | Package | Result |
| --- | --- | --- |
| `webpack --watch --mode development` | webpack-cli@7.3.1 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `webpack serve --mode development` | webpack-dev-server@6.1.0 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `rollup src/index.js --file out/rollup.js --watch` | rollup@4.70.0 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `rolldown src/index.js --file out/rolldown.js --watch` | rolldown@1.4.0 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `tsc --watch` | typescript@7.0.2 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `parcel index.html` | parcel@2.16.4 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `parcel watch index.html` | parcel@2.16.4 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `http-server` | http-server@14.1.1 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `serve` | serve@14.2.8 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `concurrently node src/server.js node src/server.js` | concurrently@10.1.0 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `pm2-runtime src/server.js` | pm2@7.1.4 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `rspack serve` | @rspack/cli@2.3.6 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `wds` | @web/dev-server@1.0.2 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `eleventy --serve --input site` | @11ty/eleventy@3.1.8 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |
| `tsc-watch --onSuccess node src/index.js` | tsc-watch@7.2.1 | exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention) |

## sigterm: 1 warned

| Command | Package | Result |
| --- | --- | --- |
| `run-p serve serve2` | npm-run-all2@9.1.0 | exited on SIGTERM but left 6 processes running, which keep ports and files busy<br>`still running: npm run serve (and 5 more)` |
