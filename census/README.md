# Census

The census runs cliprobe on the 100 most-downloaded npm packages that ship a command, and on the watch and serve modes of popular npm tools. It is how a check is calibrated before it may fail ("no false fails"), and where the numbers in the README come from. It is not part of the npm package.

| File                   | Holds                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `packages.json`        | The packages, each pinned to a version, and the commands each installs. Written by `make-list.mjs` |
| `make-list.mjs`        | Rebuilds the list from the download ranking in `npm-high-impact` and the registry                  |
| `Dockerfile`           | The image that holds the pinned packages                                                           |
| `run.mjs`              | Builds the image, runs cliprobe on every command with the network off, writes the results          |
| `results/top-100.json` | Every verdict of the last run, with the reason and evidence of each failure and warning            |
| `results/top-100.md`   | The same run for reading: counts for each check, then each finding                                 |
| `watch/list.json`      | The second census: watch and serve invocations, chosen by hand, and their pinned packages          |
| `watch/project/`       | The small project those invocations build, watch, test and serve                                   |
| `watch/Dockerfile`     | The image that holds those packages and the project                                                |
| `results/watch.json`   | Every verdict of the last run of the watch and serve census                                        |
| `results/watch.md`     | The same run for reading                                                                           |

## Running it

It needs Docker. Third-party commands never run on the host: the image is built with the network on (`npm install --ignore-scripts`), and every probe runs in its own container with `--network none`.

```sh
pnpm build                              # the census tests dist/, so no release is needed
node census/run.mjs                     # every command; about half an hour
node census/run.mjs --only tsx --only he   # a few commands, printed, results left alone
node census/run.mjs --jobs 2            # fewer containers at once (default 3)
node census/run.mjs --list watch        # the watch and serve census; about a quarter of an hour
```

Keep a laptop awake for the whole run (`caffeinate -i node census/run.mjs` on macOS): when it sleeps, the containers stop with it and the probes in them time out, which shows up as changed verdicts and commands that could not start.

Each command is probed as a user would first try it: `cliprobe -- <command>`, so `--version` and `--help`, with every default check. The image is rebuilt only when `packages.json` changes.

## The watch and serve census

`--help` and `--version` finish at once, so the top 100 say nothing about the checks that need a command that keeps running: ctrl-c, sigterm, hangup, and the closed-pipe and write-error verdicts for servers and watchers. `watch/list.json` is for those. Each entry is one invocation as a user would type it (`vite`, `jest --watchAll`, `nodemon src/server.js`), run with every default check in `watch/project`, a project with one source file, one server, a style sheet and a test for each test runner.

The list is chosen by hand, since no ranking says which commands have a watch mode. To add one, pin its package in `packages`, add the invocation to `probes`, and run the census; an invocation that exits at once in the container (a missing peer, a port in use) shows up as skips with its exit code, and should be fixed or dropped.

## Reading the results

- A `FAIL` or `WARN` in `results/top-100.md` is a claim about a real tool. Before quoting one in the README or promoting a check from warn to fail, reproduce it by hand in the container.
- "Could not start" lists commands cliprobe could not run at all. Most need an install script the image skips, or a file the package doesn't ship; they are not findings.
- Compare runs with `git diff census/results/top-100.md`. A verdict that changes between two runs of the same cliprobe on the same list is a flaky check, and a bug in cliprobe.

## Refreshing the list

```sh
node census/make-list.mjs     # needs the network; pins today's latest versions
```

Refresh it rarely and in its own commit: a new list changes every number, so results from before and after can't be compared. Commit `packages.json` and the new results together.
