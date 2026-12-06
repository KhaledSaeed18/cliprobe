# Census

The census runs cliprobe on the 100 most-downloaded npm packages that ship a command. It is how a check is calibrated before it may fail ("no false fails"), and where the numbers in the README come from. It is not part of the npm package.

| File                   | Holds                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `packages.json`        | The packages, each pinned to a version, and the commands each installs. Written by `make-list.mjs` |
| `make-list.mjs`        | Rebuilds the list from the download ranking in `npm-high-impact` and the registry                  |
| `Dockerfile`           | The image that holds the pinned packages                                                           |
| `run.mjs`              | Builds the image, runs cliprobe on every command with the network off, writes the results          |
| `results/top-100.json` | Every verdict of the last run, with the reason and evidence of each failure and warning            |
| `results/top-100.md`   | The same run for reading: counts for each check, then each finding                                 |

## Running it

It needs Docker. Third-party commands never run on the host: the image is built with the network on (`npm install --ignore-scripts`), and every probe runs in its own container with `--network none`.

```sh
pnpm build                              # the census tests dist/, so no release is needed
node census/run.mjs                     # every command; about half an hour
node census/run.mjs --only tsx --only he   # a few commands, printed, results left alone
node census/run.mjs --jobs 2            # fewer containers at once (default 3)
```

Each command is probed as a user would first try it: `cliprobe -- <command>`, so `--version` and `--help`, with every default check. The image is rebuilt only when `packages.json` changes.

## Reading the results

- A `FAIL` or `WARN` in `results/top-100.md` is a claim about a real tool. Before quoting one in the README or promoting a check from warn to fail, reproduce it by hand in the container.
- "Could not start" lists commands cliprobe could not run at all. Most need an install script the image skips, or a file the package doesn't ship; they are not findings.
- Compare runs with `git diff census/results/top-100.md`. A verdict that changes between two runs of the same cliprobe on the same list is a flaky check, and a bug in cliprobe.

## Refreshing the list

```sh
node census/make-list.mjs     # needs the network; pins today's latest versions
```

Refresh it rarely and in its own commit: a new list changes every number, so results from before and after can't be compared. Commit `packages.json` and the new results together.
