<div align="center">

<a href="https://www.npmjs.com/package/cliprobe">
  <img src="https://raw.githubusercontent.com/KhaledSaeed18/cliprobe/main/.github/assets/cliprobe-banner.png" alt="cliprobe: black-box tests for the terminal bugs that only show up in a pipe" width="100%" />
</a>

<h1>cliprobe</h1>

<p><strong>Black-box tests any command-line program for terminal-edge bugs:</strong> the ones that only show up when output is piped, cut short, or read by a script or an AI agent.</p>

<p>
  <a href="https://www.npmjs.com/package/cliprobe"><img src="https://img.shields.io/npm/v/cliprobe?logo=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/cliprobe"><img src="https://img.shields.io/npm/dw/cliprobe" alt="npm downloads" /></a>
  <a href="https://github.com/KhaledSaeed18/cliprobe/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/KhaledSaeed18/cliprobe/release.yml?branch=main&amp;label=CI" alt="CI status" /></a>
  <a href="https://www.npmjs.com/package/cliprobe"><img src="https://img.shields.io/node/v/cliprobe" alt="Node.js version" /></a>
  <a href="https://github.com/KhaledSaeed18/cliprobe/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/cliprobe" alt="License: MIT" /></a>
</p>

<p>
  <a href="https://github.com/KhaledSaeed18/cliprobe/stargazers"><img src="https://img.shields.io/github/stars/KhaledSaeed18/cliprobe?style=flat" alt="GitHub stars" /></a>
  <a href="https://github.com/KhaledSaeed18/cliprobe/issues"><img src="https://img.shields.io/github/issues/KhaledSaeed18/cliprobe" alt="GitHub issues" /></a>
  <a href="https://github.com/KhaledSaeed18/cliprobe/releases"><img src="https://img.shields.io/github/v/release/KhaledSaeed18/cliprobe" alt="Latest release" /></a>
</p>

</div>

---

```sh
npx cliprobe -- tsx
```

```
cliprobe 1.12.0: closed-pipe, write-error, slow-pipe, color, pipe-escapes, stdin, ctrl-c, sigterm, hangup, restore, control-chars checks for tsx

closed-pipe
  FAIL   tsx --version  crashed when stdout was closed (exit 0 -> 1)
                        Error: write EPIPE (at node_modules/tsx/dist/cli.mjs:53:36962)
  PASS   tsx --help     exited quietly

write-error
  WARN   tsx --version  crashed with a stack trace when a write to stdout failed (exit 1)
                        Error: ENOSPC: no space left on device, write (at node_modules/tsx/dist/cli.mjs:53:36962)
  WARN   tsx --help     exited 0 though every write to stdout failed (no space left on device), so `> file` on a full disk looks like success

slow-pipe
  SKIP   tsx --version  wrote 27 bytes to stdout, which a pipe holds whole (64 KiB), so none can be lost
  SKIP   tsx --help     wrote 26175 bytes to stdout, which a pipe holds whole (64 KiB), so none can be lost

color
  PASS   tsx --version  no color in a pipe or in a terminal
  FAIL   tsx --help     printed color codes into a pipe
                        stdout line 5: \x1b[1mUsage:\x1b[22m

pipe-escapes
  PASS   tsx --version  no cursor, erase, hyperlink, title or redraw codes in a pipe
  PASS   tsx --help     no cursor, erase, hyperlink, title or redraw codes in a pipe

stdin
  PASS   tsx --version  finished without waiting for stdin
  PASS   tsx --help     finished without waiting for stdin

ctrl-c
  SKIP   tsx            needs a probe that keeps running, such as a watch or serve command (--probe), or --bare

sigterm
  SKIP   tsx            needs a probe that keeps running, such as a watch or serve command (--probe), or --bare

hangup
  SKIP   tsx            needs a probe that keeps running, such as a watch or serve command (--probe), or --bare

restore
  PASS   tsx --version  left no terminal mode switched on and the terminal's settings as it found them when it exited
  PASS   tsx --help     left no terminal mode switched on and the terminal's settings as it found them when it exited

control-chars
  SKIP   tsx            no {fixture} in the arguments; add a probe that takes a path, e.g. --probe "ls {fixture}"

2 failed, 2 warned, 8 passed, 6 skipped
```

<sub>tsx 4.23.15 on Linux, run offline in a container in December 2026. On macOS, write-error is skipped.</sub>

## Why cliprobe?

When a program's output goes into a reader that stops early (`| head`, `grep -q`, a closed agent pipe), its next write to stdout fails. A well-behaved program exits quietly. Many Node.js CLIs instead crash with `Error: write EPIPE`, a stack trace, and exit code 1. That breaks scripts running under `set -o pipefail` and confuses agents that read stderr.

In a census of the 100 most-downloaded npm packages that ship a command (119 commands, run offline in a throwaway container), **9 crashed this way every time**: esbuild, browserslist, update-browserslist-db, autoprefixer, husky, tsconfck, ts-jest, rolldown, and tsx on `--version`. Since then esbuild, browserslist and autoprefixer have fixed it; the other six still crash at their December 2026 versions. The best-known existing CLI auditor rated the first 8 as passing its SIGPIPE check. The same census found two commands that print color codes into a pipe (`giget --help`, `tsx --help`), five whose `--help` or `--version` waits for stdin (he, cssesc, ansi-html, webpack and webpack-dev-server), and no false failures: every `FAIL` reproduced by hand. (A census of `--help` and `--version` can't exercise slow-pipe, ctrl-c, sigterm, hangup or control-chars, which need a command that prints a lot, keeps running or takes a path; their fixtures and real-tool tests are in `test/`, and a [second census](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/watch.md) runs 46 watch and serve modes for the checks that need a command that keeps running.) The census is repeatable: [`census/`](https://github.com/KhaledSaeed18/cliprobe/tree/main/census) pins the packages, runs them offline with one command, and keeps [the latest results](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/top-100.md).

The other checks cover the rest of what goes wrong between a program and the thing reading it: output lost on a full disk while the program exits 0, color codes leaking into logs and agent transcripts, Ctrl-C that is ignored or ends in a stack trace, child processes left running after `kill` or `docker stop`, servers that keep running after their terminal closes, a terminal left with a hidden cursor or no line wrapping after Ctrl-C, and file names that can send escape sequences to your terminal.

- **Evidence, never a score.** Every result is a verdict with the error line, the first stack frame in the target's own code, or the escape sequence that leaked.
- **No false fails.** A new check starts as warn-only and is calibrated against real tools before it may fail.
- **Deterministic.** A closed pipe is a FIFO closed before the program starts, Ctrl-C is a signal to its process group, and the terminal is always 80×24.
- **Any language.** It tests the program from the outside, so a Go, Rust, Python or shell CLI works as well as a Node.js one.
- **Zero dependencies.** Nothing but Node.js and, for the terminal checks, the system's `script` command.

## Contents

- [Installation](#installation)
- [Usage](#usage)
- [Config file](#config-file)
- [Exit codes](#exit-codes)
- [In CI](#in-ci)
- [JSON output](#json-output)
- [In your test suite](#in-your-test-suite)
- [Stability](#stability)
- [Checks](#checks): [closed-pipe](#closed-pipe), [write-error](#write-error), [slow-pipe](#slow-pipe), [color](#color), [pipe-escapes](#pipe-escapes), [stdin](#stdin), [ctrl-c](#ctrl-c), [sigterm](#sigterm), [hangup](#hangup), [restore](#restore), [control-chars](#control-chars), [info checks](#info-checks)
- [Fixing a failure in a Node.js CLI](#fixing-a-failure-in-a-nodejs-cli)
- [Agent skill](#agent-skill)
- [Safety](#safety)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)

## Installation

Requires Node.js 22.12 or later, on macOS or Linux (including Alpine). Windows isn't supported yet. The terminal checks (color, hangup, restore and control-chars) also need the system's `script` command, which macOS has and most Linux distributions install by default. Without it they're skipped, and each skip says so. If it's missing, install the package that has it: `bsdutils` on Debian and Ubuntu, `util-linux-script` on Fedora, `util-linux-misc` on Alpine. The write-error check needs Linux's `/dev/full`, so it's skipped on macOS.

Run it without installing:

```sh
npx cliprobe -- <command>
```

Or add it to a project, to run in CI against your own CLI or [from its test suite](#in-your-test-suite):

```sh
npm install --save-dev cliprobe    # or: pnpm add -D cliprobe
```

## Usage

```sh
npx cliprobe -- <command>                 # probes "<command> --version" and "<command> --help"
npx cliprobe -- <command> [args...]       # probes exactly this invocation
npx cliprobe --probe "watch app.ts" -- tsx   # adds a probe: --version, --help and "watch app.ts"
npx cliprobe -- node ./dist/cli.js list   # test your own CLI before publishing
npx cliprobe --json -- <command>          # machine-readable results
npx cliprobe --format junit -o report.xml -- <command>   # JUnit file for CI; human report on stdout
npx cliprobe --format github -- <command>   # in GitHub Actions: the report, plus an annotation per finding
npx cliprobe -- ls {fixture}              # {fixture}: a directory of hostile file names
npx cliprobe --bare -- htop               # the command alone: a REPL, a full-screen program, a server
npx cliprobe --check startup,baseline -- node ./dist/cli.js   # info checks, only when named
npx cliprobe --strict --skip restore -- node ./dist/cli.js server   # warnings fail too, except restore's
npx cliprobe                              # no command: the run in cliprobe.config.json
```

| Option                       | Meaning                                                                                                                                                                                                                                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--bare`                     | Probe the command with no arguments instead of `--version` and `--help`, as a probe you wrote                                                                                                                                                                                                |
| `--probe <args>`             | Also probe `<command> <args>`; repeat it for several. Split like a shell command line (quotes and backslashes, no variables or wildcards). The args after `<command>` aren't kept: with `-- node ./cli.js`, write `--probe "./cli.js watch"`                                                 |
| `--config <path>`            | Read this [config file](#config-file) instead of `cliprobe.config.json`; give no command with it                                                                                                                                                                                             |
| `--check <name>`             | Run only this check; repeat it or use commas for several                                                                                                                                                                                                                                     |
| `--skip <name>`              | Leave this check out; repeat it or use commas for several                                                                                                                                                                                                                                    |
| `--strict`                   | Exit 1 on a warning too, not only on a failure                                                                                                                                                                                                                                               |
| `--format <name>`            | Output format: `human` (default), `json`, `markdown` (a GitHub job summary or PR comment), `junit` (XML for CI test reports) or `github` (the human report, then an annotation for each failure and warning, for a GitHub Actions step)                                                      |
| `--json`                     | Same as `--format json`                                                                                                                                                                                                                                                                      |
| `-o`, `--output-file <path>` | Write the `--format` report to a file (replaced atomically, keeping its mode and following symlinks, with parent folders created; a FIFO, `/dev/stdout` or `/dev/fd/N` is written in place); the human report still prints. For a path that starts with `-`, write `-o=<path>` or `./<path>` |
| `--timeout <ms>`             | Kill a probe after this long (default 15000, at most 2147483647, about 24 days); a command still running then is judged on what it did so far                                                                                                                                                |
| `-h`, `--help`               | Show help                                                                                                                                                                                                                                                                                    |
| `-v`, `--version`            | Show the version                                                                                                                                                                                                                                                                             |

An option's value follows it or comes after `=` (`--format=json`). A value that is another option, as in `-o --strict`, is a usage error rather than a file named `--strict`. `--probe` is the exception: its value may start with `-`, to probe a flag (`--probe --json`).

A probe runs `<command>` with its own args, in place of the args after the command, not after them. So when the command is an interpreter, name the script in every probe: `npx cliprobe --probe "./dist/cli.js watch" -- node ./dist/cli.js` probes `node ./dist/cli.js` and `node ./dist/cli.js watch`, while `--probe watch` would run `node watch`. A probe that exits with a failure code and is skipped says so in its reason, with the error line from stderr as evidence, so a probe that never ran as intended doesn't pass for a quiet skip.

## Config file

A project can keep its run in `cliprobe.config.json`, so the command is the same on every machine and in CI:

```json
{
  "command": "node ./dist/cli.js",
  "probes": ["serve --port 0", "scan {fixture}"],
  "strict": true,
  "accept": [
    {
      "check": "ctrl-c",
      "probe": "serve --port 0",
      "reason": "exits 0 on Ctrl-C on purpose, as tsc --watch does"
    }
  ]
}
```

```sh
npx cliprobe    # with no command, reads cliprobe.config.json from the current directory
```

| Key                 | Meaning                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `command`           | The program, required. Unlike on the command line, everything in it belongs to the program, so with `node ./dist/cli.js` the probes are `--version`, `--help` and each of `probes`, all after the script |
| `probes`            | More invocations, each the arguments after the program, as `--probe`                                                                                                                                     |
| `bare`              | `true` probes the program alone instead of `--version` and `--help`, as `--bare`                                                                                                                         |
| `defaultProbes`     | `false` leaves out `--version` and `--help`, so only `probes` run                                                                                                                                        |
| `checks`, `skip`    | Arrays of check names, as `--check` and `--skip`                                                                                                                                                         |
| `strict`, `timeout` | As `--strict` and `--timeout`                                                                                                                                                                            |
| `accept`            | Failures and warnings the project knows about; see below                                                                                                                                                 |

`command` and each probe are a string, split like a shell command line (quotes and backslashes, no variables or wildcards), or an array of arguments, taken as they are. The file is plain JSON, never code. A key cliprobe doesn't know is a usage error (exit `2`), so a typo can't silently drop a probe; `$schema` is allowed.

Options on the command line add to the file: `--probe` and `--skip` join its lists, `--bare` and `--strict` switch on what it left off, and `--check` and `--timeout` replace its values. So `npx cliprobe --check closed-pipe` runs one check on the project's probes, and `--format` and `--output-file` work as usual. A command on the command line is a different run: `npx cliprobe -- ls` ignores the file. `--config <path>` reads another file; the program still runs in the current directory.

### Accepted findings

`accept` is for a failure or warning you have looked at and decided to live with, so that `--strict` (or a failing check) can gate everything else. Each entry names a `check`, a `reason`, and usually a `probe`, written as in `probes` (`"--help"` and `"--version"` name the default ones); without `probe` it covers every probe of that check.

An accepted result is never hidden. It keeps its verdict in every report, with the reason under it, and only stops counting toward the exit code:

```
ctrl-c
  WARN   node ./dist/cli.js serve --port 0  exited 0 after Ctrl-C, so a script cannot tell it was interrupted (130 is the convention)
                                            accepted: exits 0 on Ctrl-C on purpose, as tsc --watch does
```

The summary line counts it too, as `(1 accepted in the config)`.

In JSON the result gains `"accepted": { "reason": "..." }`; in JUnit it passes, with the verdict and the reason in its output. Only `FAIL` and `WARN` can be accepted. An entry that names an unknown check, or a probe that isn't part of the run, is a usage error. When an accepted finding stops occurring, because the bug was fixed, cliprobe says so on stderr, so the entry can be removed.

## Exit codes

| Code | Meaning                                                                                                                                             |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | No check failed                                                                                                                                     |
| `1`  | A check failed, or warned with `--strict`, and the [config file](#accepted-findings) doesn't accept it                                              |
| `2`  | Usage error (a mistake in the config file is one), the command could not run, or the report could not be written (to stdout or the `--output-file`) |

Any non-zero exit fails a CI step, so cliprobe works as a gate.

A system without a writable temporary folder (`TMPDIR`) also exits `2`, before any check runs. A command that can't run is reported once, before any check runs, with exit `2` and no report: one that isn't on `PATH`, a directory, a file without the execute bit (`chmod +x`), or a script whose `#!` interpreter is missing. A file this system can't execute at all, such as a binary built for another platform, makes every check say could-not-run (`ERROR`), so cliprobe exits `2` there too; on Linux, where `/bin/sh` tries such a file as a script, cliprobe recognizes the shell's complaint. An `--output-file` path that can't be written, such as a directory or a folder without write permission, is also reported before any check runs, with exit `2`. If the file still can't be written at the end, cliprobe prints the human report first, so no result is lost, then the error, and exits `2` even when a check failed: CI fails the step either way.

## In CI

A failed check exits 1, so the step fails. Warnings don't fail it unless you add `--strict`; with `--strict`, `--skip` leaves out a check whose warning you accept. Add `--probe` for a command that keeps running and one with `{fixture}`, so a single step covers every check. Use a Linux runner, where write-error also runs. In GitHub Actions, write a Markdown report to the job summary while the log keeps the human report:

```yaml
- name: Check the CLI for terminal-edge bugs
  run: npx --yes cliprobe@1 --format markdown --output-file "$GITHUB_STEP_SUMMARY" -- node ./dist/cli.js
```

To see each finding on the workflow run and on the pull request's checks, without opening the log, use `--format github`. It prints the human report, then a GitHub annotation for every result that needs attention: an error for a `FAIL` or could-not-run (and for a `WARN` under `--strict`), a warning for a `WARN`, and a notice for a finding the [config file accepts](#accepted-findings).

```yaml
- name: Check the CLI for terminal-edge bugs
  run: npx --yes "cliprobe@^1.9" --format github -- node ./dist/cli.js
```

The report quotes the program under test, and GitHub reads a workflow command from any log line that starts with `::`. So cliprobe prints the report with command processing stopped (`::stop-commands::`) behind a random token, and escapes every annotation onto one line: a program can't use cliprobe's output to forge an annotation or run another workflow command.

With a [config file](#config-file) in the repository, the step needs no probes of its own; ask for 1.8 or later, the first version that reads it:

```yaml
- run: npx --yes "cliprobe@^1.8" --format markdown --output-file "$GITHUB_STEP_SUMMARY"
```

For CI systems that read test results, write JUnit XML instead and keep it even when the step fails:

```yaml
- run: npx --yes cliprobe@1 --format junit --output-file reports/cliprobe.xml -- node ./dist/cli.js
- uses: actions/upload-artifact@v7
  if: always()
  with:
    name: cliprobe-report
    path: reports/cliprobe.xml
```

In JUnit, each check is a test suite and each probe a test case: `FAIL` is a failure, could-not-run an error, `SKIP` skipped; `WARN`, `INFO`, `PASS` and an [accepted](#accepted-findings) `FAIL` or `WARN` pass, with the verdict and reason in the case's output.

## JSON output

`--format json` (or `--json`) writes one report, described by a JSON Schema that ships in the package as `cliprobe/schema.json`. [`probe()`](#in-your-test-suite) returns the same report as an object:

```json
{
  "tool": "cliprobe",
  "schemaVersion": 1,
  "version": "1.7.0",
  "command": "node",
  "checks": ["ctrl-c"],
  "strict": false,
  "summary": { "pass": 0, "fail": 1, "warn": 0, "skip": 0, "error": 0, "info": 0 },
  "results": [
    {
      "check": "ctrl-c",
      "invocation": ["node", "server.js"],
      "verdict": "fail",
      "reason": "ignored Ctrl-C: still running 3 s later",
      "details": {
        "sentAfterMs": 1003,
        "exitedAfterMs": null,
        "exitCode": null,
        "signal": "SIGKILL",
        "leftRunning": [],
        "stderrAfter": ""
      }
    }
  ]
}
```

`strict` says whether `--strict` was given (added in 1.1). Every result has the same five fields: `check`, `invocation` (the command and arguments that ran), `verdict` (`pass`, `fail`, `warn`, `skip`, `error` for could-not-run, or `info`), `reason` (a sentence for a person) and `details`, plus `evidence` when there is a line to quote and, since 1.8, `accepted` (an object with the `reason`) when the [config file accepts](#accepted-findings) the result; `summary` counts verdicts as before. `details` holds the check's own measurements, such as exit codes, timings, the terminal modes left on or the processes left running; the schema describes each check's. Text from the program under test is escaped: control characters, line separators and bidi overrides appear as `\u` escapes, so the report can't drive a terminal when printed. The human report shows them as `\x1b`-style escapes and doubles a backslash the program printed, so `\\x1b` is text and `\x1b` a real escape character; it cuts evidence longer than 200 characters, which the JSON has in full.

## In your test suite

cliprobe is also a library: `probe()` runs the checks and returns the report as an object, so your own tests can hold your CLI to them. It works with any test runner; with Vitest:

```ts
import { expect, test } from 'vitest';
import { failing, formatReport, probe } from 'cliprobe';

test('the CLI behaves in pipes, on Ctrl-C and on a full disk', async () => {
  const report = await probe('node ./dist/cli.js', {
    probes: ['serve --port 0', 'scan {fixture}'],
  });
  // On a failure, the message is the report a person would read.
  expect(failing(report), formatReport(report)).toEqual([]);
}, 120_000);
```

`probe(command, options)` takes the program as the [config file](#config-file) does: `command` is all of it, script included, as a string or an array, and the options are the file's other keys (`probes`, `bare`, `defaultProbes`, `checks`, `skip`, `strict`, `timeout`, `accept`). It resolves to the same report as [`--format json`](#json-output), with TypeScript types: `result.check` narrows `result.details` to that check's fields.

| Export                                   | What it does                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `probe(command, options?)`               | Runs the checks and resolves to the report. A check that fails is a result, never an exception                                               |
| `failing(report)`                        | The results that fail the run: every `fail`, plus every `warn` with `strict`, except those `accept` covers                                   |
| `exitCode(report)`                       | `0`, `1` or `2`, as the CLI would exit                                                                                                       |
| `formatReport(report, format?)`          | The report as text: `human` (default), `json`, `markdown`, `junit` or `github`, escaped as in the CLI. `{ color: true }` paints the verdicts |
| `readConfig(path?)`                      | Reads `cliprobe.config.json`, so a test probes exactly what `npx cliprobe` does: `const { command, ...options } = readConfig()`              |
| `ProbeError`                             | What `probe()` rejects with when the run can't start; its `code` is `USAGE`, `COMMAND` or `PLATFORM`                                         |
| `CHECK_NAMES`, `FORMAT_NAMES`, `version` | The check names in run order, the format names, and the cliprobe version                                                                     |

To assert on one check, read the results; the verdict and the check name are stable, the wording of `reason` is not:

```ts
const report = await probe('node ./dist/cli.js', { checks: ['closed-pipe'] });
expect(report.results.map((r) => r.verdict)).toEqual(['pass', 'pass']);
```

A few things to know:

- **Give the test time.** A probe that keeps running costs a few seconds in each check, so a full run takes from a few seconds to a minute or more. `checks` and `defaultProbes: false` keep a test to exactly what it asserts.
- **Run probes one after another.** The checks measure time, so several `probe()` calls at once on a busy machine can turn a slow answer into a wrong verdict.
- **It is the same run as the CLI.** The program starts in the current directory, without a shell, with a temporary `HOME` and [a minimal environment](#the-probes-environment), and anything it leaves running is killed. If the test process exits early, cliprobe kills the probe in progress and removes its temporary files on the way out.
- **Importing it does nothing.** No output, no signal handlers, no work until `probe()` is called. The package is ESM with types included and no dependencies; `require('cliprobe')` works too.

## Stability

From 1.0, cliprobe follows semantic versioning, and these hold for every 1.x release:

- **No new failures.** A minor release never makes a passing or warning program fail. New checks, and new things an existing check notices, only warn until the next major release. So `cliprobe@1` in CI turns red only when your program changes.
- **Names and exit codes.** Check names, verdicts, options, config file keys and exit codes stay as they are.
- **`--strict` opts out of the first promise.** It fails on warnings, so a new warning in a minor release can fail your build. Pin an exact version (`cliprobe@1.7.0`) if that matters, or `--skip` the check.
- **JSON.** `schemaVersion` stays `1`. Fields are only added, never removed, renamed or given a new type.
- **The API.** The functions `cliprobe` exports, their options and the report they return follow the same rules: they are only added to.
- **Not covered.** The wording of `reason` and `evidence`, and the human, Markdown and `github` output, are for people and may change. Match on `check` and `verdict`, not on text.

## Checks

A default run does the eleven checks below: closed-pipe, write-error, slow-pipe, color, pipe-escapes, stdin, ctrl-c, sigterm, hangup, restore and control-chars. Each one reports evidence, never a score. Two info checks, startup and baseline, run only when you name them with `--check`.

A command that keeps running, such as a server, a watcher or a full-screen program, is what ctrl-c, sigterm, hangup and restore need. Give it after the command, or add it with `--probe` to keep the `--version` and `--help` probes in the same run; ctrl-c, sigterm and hangup only run the probes you name, and control-chars only those with `{fixture}`, so one run covers every check:

```sh
npx cliprobe --probe "serve --port 0" --probe "scan {fixture}" -- my-cli
```

The other checks judge it on what it did before the timeout (`--timeout`, 15 seconds by default): a crash once stdout is closed still fails, color or a spinner in a pipe still counts, and stdin is skipped. The timeout is paid once: after the first check sees the command still running, the others watch it for 3 seconds.

### closed-pipe

cliprobe runs the command twice: once normally, then with stdout set to a pipe whose reading end is already closed, so the first write fails every time, even for fast native programs. Results:

| Verdict | Meaning                                                                                                                    |
| ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Exited quietly, or was stopped by SIGPIPE (the Unix convention), or kept running without a write error                     |
| `FAIL`  | Printed an EPIPE error or stack trace and changed its exit code, or hung, or crashed on it while a normal run kept running |
| `WARN`  | Printed a write error but kept its exit code                                                                               |
| `SKIP`  | Wrote nothing to stdout for this invocation (or before the timeout), so pass args that print something                     |

Servers and watchers crash the same way. In the [census of watch and serve modes](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/watch.md) (46 invocations of popular npm tools, December 2026), 37 printed to stdout, and 20 of those died with `Error: write EPIPE` as soon as their stdout reader went away, each reproduced by hand with `| head -n 0`: `vite build --watch`, `jest --watchAll`, `vitest --watch`, `mocha --watch`, parcel (serving and watching), `rolldown --watch`, `tsup --watch`, `tsdown --watch`, `babel --watch`, `swc --watch`, `rspack serve`, live-server, lite-server, sirv, srvx, `pm2-runtime`, `run-p`, tsc-watch and `stylus -w`. None was flagged falsely. An earlier run on 38 such modes, before the list was kept in the repository, is what turned this from a warning into a failure in 0.7.

### write-error

cliprobe runs the command twice: once normally, then with stdout set to `/dev/full`, a Linux device where every write fails with `ENOSPC` (no space left on device), exactly as on a full disk. A program whose output never arrived must say so and exit non-zero, or `my-cli > report.json` on a full disk looks like success to the script, CI job or agent that ran it. GNU coreutils, git and Python do this. Node.js programs that print with `console.log` don't: it drops the failed write silently, and the program exits 0. Results:

| Verdict | Meaning                                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Exited non-zero (with its error as evidence) or was stopped by a signal, or, for a command that keeps running, kept running |
| `WARN`  | Exited 0 though its output was lost, crashed with a stack trace, or hung                                                    |
| `SKIP`  | Wrote nothing to stdout for this invocation (or before the timeout), or the system has no `/dev/full` (macOS)               |

The check is new in 1.7 and only warns. The December 2026 census shows why it should stay that way for now: of the 157 `--help` and `--version` runs of the top 100 npm commands that print something, 138 warned. 119 exited 0 with their output lost, among them esbuild, eslint, prettier and `tsc`, and 19 crashed with a stack trace; only 19, such as pnpm and uuid, reported the error and exited non-zero. Every one checked by hand was real (`esbuild --version > /dev/full; echo $?` prints 0), so the warning is true, but a check that most tools would fail is not one to gate a build on yet. It runs on Linux only, since macOS has no `/dev/full`; run it in CI on a Linux runner, or in a container.

### slow-pipe

cliprobe runs the command with stdout in a file, where every write completes at once, then with stdout in a pipe that nobody reads until the program exits (or half a second passes), as a pager, a slow consumer or a busy log collector does. A pipe holds 64 KiB; what a program writes beyond that waits until the reader takes some. A program that exits while output is still waiting loses it, and the reader gets the first 64 KiB and an exit code of 0. In Node.js that is `process.exit()` right after a large `console.log` or `process.stdout.write`: `my-cli list --json | jq` fails on JSON cut off in the middle, only in a pipe and only once the output is large. Results:

| Verdict | Meaning                                                                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Every byte arrived through the slowly read pipe                                                                                                                           |
| `WARN`  | The pipe got only the start of the output (the evidence is the byte where it stopped), or the program hung                                                                |
| `SKIP`  | Wrote nothing, or less than 64 KiB, which a pipe holds whole; wrote more than 64 MiB; kept running; or wrote something different on every run, so nothing can be compared |

The check is new in 1.11 and only warns. `--help` and `--version` rarely print 64 KiB, so it mostly judges the probes you write: give it the command that prints your largest output, such as `--probe "list --json"`. Before it warns, it runs the command into a file once more and compares, so a program whose output changes between runs is skipped, never blamed.

The census of `--help` and `--version` says nothing here: all 240 runs printed less than 64 KiB. So it was tried on 15 commands from the same packages doing real work with larger output (parsing, formatting, converting and listing). 12 passed, among them acorn, prettier, marked, js-yaml, json5 and `npm ls --all`. 3 warned, he, jsesc and cssesc, each confirmed by hand with a plain shell pipe: `jsesc "$text" | (sleep 1; wc -c)` prints 65536 for 84002 bytes of output, and exits 0. All three end with `process.exit(0)`.

### color

cliprobe runs the command up to three times: into a pipe, under a real terminal (a pseudo-terminal through the system's `script` command, 80×24), and under a terminal with `NO_COLOR=1`. Every run gets `TERM=xterm-256color` and no `CI` variable, so a program can't pass just because the terminal type looks colorless, and color libraries that force color in CI don't fail it. Color codes in piped output end up in log files and agent transcripts as `\x1b[31m` noise. Results:

| Verdict | Meaning                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------- |
| `PASS`  | No color in a pipe; in a terminal, either no color at all or color that `NO_COLOR` turns off                  |
| `FAIL`  | Printed color or style codes (bold counts, a bare reset doesn't) to stdout in a pipe                          |
| `WARN`  | Printed color to stderr in a pipe, or kept printing color under `NO_COLOR`                                    |
| `SKIP`  | Printed nothing, kept running or waited for input, or no `script` command (see [Installation](#installation)) |

Many classic tools (git, BSD `ls` and `grep`) color correctly but don't implement [`NO_COLOR`](https://no-color.org), so they get a `WARN`, never a `FAIL`. Probe a command that prints color in normal use: almost no CLI colors its `--help`.

### pipe-escapes

cliprobe runs the command into a pipe, with the same environment as the color check, and looks at stdout and stderr for terminal control codes that only make sense on a screen: cursor movement, line and screen erases, mode switches such as hiding the cursor, hyperlinks (OSC 8), window titles, and carriage returns that redraw a line. Spinners and progress bars are the usual source. In a pipe they turn logs and agent transcripts into `\r\x1b[2K` noise. Results:

| Verdict | Meaning                                                                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | None of those codes reached the pipe (color is the color check's business)                                                                     |
| `FAIL`  | An escape sequence reached stdout or stderr; the reason lists which kinds                                                                      |
| `WARN`  | Only carriage returns reached the pipe, redrawing a line as a progress meter does, or only control codes this check started looking for in 1.5 |
| `SKIP`  | Printed nothing                                                                                                                                |

A carriage-return redraw only warns because some tools draw a progress meter on stderr into a pipe by design: curl does, unless you pass `-s`. Before this check could fail, it ran on 78 commands doing real work (builds, linters, test runners, scaffolders, package managers and system tools) and 38 watch modes and dev servers, offline in a throwaway container. Every escape sequence it found was a real bug, such as a prompt hiding the cursor in a pipe (`changeset init`), `mocha --watch` hiding the cursor and `tsc --watch` clearing the screen; none was a false failure. Probe a command that does real work, such as an install or a build: `--help` and `--version` rarely draw spinners. With `{fixture}` in the args, the hostile file names themselves are left to the control-chars check: a lister that prints them raw into a pipe, as `ls` does, passes. If the codes come from data you passed in (a file you `cat`), they are yours, not the program's.

Since 1.5 the check also finds the other escape sequences: saving and restoring the cursor (`ESC 7`, `ESC 8`), a full reset that clears the screen (`ESC c`), character set and keypad switches, device control strings (DCS, APC, PM, SOS), OSC codes without a `;` (`ESC ] 104`), and their 8-bit forms (C1 CSI and OSC, such as U+009B followed by `2J`), as UTF-8 text: a lone `0x9b` byte isn't valid UTF-8, so a UTF-8 terminal doesn't act on it. They only warn. A census in November 2026, of the same top-100 commands, real-work runs and watch modes (361 runs with cliprobe 1.6.0, offline), found none of them in any program's output, so it flagged no working program and found no real bug either; making them fail would be a breaking change, so it waits for 2.0 at the earliest. `details.stdoutKinds` and `details.stderrKinds` name them as `escape`, `reset`, `string`, `osc` and `c1`. A program that also prints one of the sequences above still fails.

### stdin

Agents and CI runners often start a command with stdin as a pipe that stays open and never receives anything. A program that reads stdin, or asks a question, then waits forever. cliprobe runs the command three ways: with stdin closed (`/dev/null`), with an open pipe, and, if that hangs, with a pipe it closes partway through. Finishing only after the close proves stdin was the cause. The open pipe gets 3 seconds, or twice the time the command took with stdin closed plus 1 second if that is longer, so a program that is just slow to answer isn't mistaken for one that waits. The pipe in the third run is closed after 1 second, or after that longer time for a slow command. Each run still stops at `--timeout`. Results:

| Verdict | Meaning                                                                                                                                                |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PASS`  | Finished without waiting for stdin                                                                                                                     |
| `FAIL`  | `--version` or `--help` waited for stdin before answering: they must never need input                                                                  |
| `WARN`  | A probe you wrote printed an unfinished line, like a question, then waited: it prompts even though stdin isn't a terminal                              |
| `SKIP`  | A probe you wrote waited silently, like a filter (`grep pattern`), the hang wasn't caused by stdin, or the command is too slow for `--timeout` to tell |

In the census of the top 100 npm CLIs, 9 of 238 `--help` and `--version` runs failed, each confirmed by hand. he, cssesc and ansi-html read stdin before looking at their arguments. webpack and webpack-dev-server, when webpack-cli is missing, ask whether to install it and wait for an answer without checking for a terminal. With no arguments, 17 tools waited on stdin as filters by design, which is why probes you write never fail this check.

### ctrl-c

cliprobe lets the command run for 1 second, then sends SIGINT to its process group, which is what a terminal does when you press Ctrl-C, and gives it 3 seconds to exit. stdin is left open, as a terminal leaves it, so a server that stops at the end of stdin (`esbuild --serve`) keeps running until the Ctrl-C. Results:

| Verdict | Meaning                                                                                                                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Stopped by SIGINT, exited 130 (the convention), or exited with another failure code                                                                                                                      |
| `FAIL`  | Still running 3 seconds later, or printed a stack trace or traceback after the Ctrl-C                                                                                                                    |
| `WARN`  | Exited 0, so a script or an agent can't tell the work was interrupted, or exited but left processes running that ignored the Ctrl-C (the evidence names the first)                                       |
| `SKIP`  | Finished before the Ctrl-C, as `--version` and `--help` do: probe a command that keeps running. With `--bare`, also a command still running after the Ctrl-C that never printed anything, as a REPL does |

A stack trace printed before the Ctrl-C doesn't count. Python's default `KeyboardInterrupt` traceback is the classic failure here, so `python3 -c 'import time; time.sleep(30)'` fails. Across 42 watch modes, dev servers and long tasks run offline (vite, webpack, tsc, jest, Next.js, Nuxt, Astro, wrangler, nodemon and more), every one stopped within 60 ms of the Ctrl-C, whether it came after 1, 3 or 6 seconds, so the timing rarely matters. 13 of them exit 0 on purpose, among them `tsc --watch`, webpack, `next dev` and `nuxt dev`: that is a warn, not a fail. The repeatable [census of watch and serve modes](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/watch.md) agrees: of its 45 invocations that kept running, none failed, and 14 exit 0 after Ctrl-C (so does `tsc-watch` in most runs; in a few it dies by SIGINT first).

A REPL run with `--bare` (`npx cliprobe --bare -- python3`) gets a pipe as stdin here, not a terminal, so it waits to read a script and may not stop on Ctrl-C, which nobody at a terminal sees. So with `--bare`, a command that is still running 3 seconds after the Ctrl-C and never printed anything is skipped, as restore skips REPLs, rather than failed. One that printed something first, such as a server's banner, still fails. To check a REPL's Ctrl-C, try it in a terminal.

The verdict is about the program itself: it passes once it exits, even if a child still holds its output open. What it leaves running gets 1 more second to follow, then is listed and killed. A process still there ignored the Ctrl-C, as a shell's background job does (`sh -c 'worker & server'`), so it would outlive the terminal's Ctrl-C too: that is a warn, added in 1.4.

### sigterm

`kill <pid>`, `docker stop`, systemd, pm2 and CI runners that cancel a job send SIGTERM to the program alone, not to its process group as a terminal sends Ctrl-C. So a program that started children (a dev server, a worker pool, a shell running a command) has to stop them itself. If it exits without doing so, they keep running with nobody to stop them, holding their ports and files. cliprobe lets the command run for 1 second, sends SIGTERM to it alone, and gives it 3 seconds to exit and 1 more second for its children to follow, then lists what is still running and kills it: in its process group, and the processes it started in a group or session of their own (Node's `detached`, `setsid`, daemons). stdin is left open, as for ctrl-c. Results:

| Verdict | Meaning                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Exited, by the signal or with any exit code, and left nothing running                                                                       |
| `WARN`  | Exited but left processes running (the evidence names the first), still running 3 seconds later, or printed a stack trace after the SIGTERM |
| `SKIP`  | Finished before the SIGTERM, as `--version` and `--help` do: probe a command that keeps running                                             |

It only warns for now. Across 44 watch modes, dev servers and long tasks run offline, every one exited within 90 ms of the SIGTERM, and 37 left nothing behind: vite, webpack, tsc, jest, Next.js, Nuxt, Astro, wrangler, nodemon, concurrently and more stop their own children. All 7 warnings were real, with the process still running 5 seconds later: `npm run dev`, `npm run serve` and `npx vite`, because npm dies on SIGTERM without passing it on (run `node` directly in a container or a process manager), and shell wrappers such as `sh -c 'node server.js'` or `bash -c 'sleep 30; echo done'`. Nothing ignored SIGTERM or printed a stack trace. In the repeatable [census of watch and serve modes](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/watch.md), 44 of 45 left nothing behind; `run-p` (npm-run-all2) exits and leaves its npm scripts running.

### hangup

Closing a terminal tab or losing an SSH connection sends SIGHUP to whatever was running in the foreground, and ends its stdin. A program that survives that keeps running with nobody to see it, holding its port: the next start then fails with "address already in use". cliprobe runs the command under a terminal for 1 second, then closes that terminal for real, and gives the command and everything it started 3 seconds to end. What is still running then is listed and killed. Results:

| Verdict | Meaning                                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Ended when its terminal closed, and left nothing running                                                                               |
| `WARN`  | Still running 3 seconds later, or ended but left processes running (the evidence names the first)                                      |
| `SKIP`  | Finished before the terminal closed, as `--version` and `--help` do: probe a command that keeps running. Or no usable `script` command |

It only warns, because some programs survive on purpose: a daemon that reloads its configuration on SIGHUP, or anything started with `nohup`. If that is yours, [accept the warning](#config-file) with that reason. The usual way to get it by accident is a child started with Node's `detached` option or `setsid`: it has a session of its own, which the terminal's SIGHUP never reaches. The verdict can differ between systems: a program that handles SIGHUP without exiting and then prints something ends on Linux, where writing to a closed terminal fails, but not on macOS. In the repeatable [census of watch and serve modes](https://github.com/KhaledSaeed18/cliprobe/blob/main/census/results/watch.md), run on Linux, all 45 invocations that kept running ended with their terminal and left nothing behind.

### restore

Spinners, prompts and full-screen programs switch terminal modes on: they hide the cursor, open the alternate screen, turn on mouse reporting or bracketed paste, or turn line wrapping off. If they don't switch them back off on the way out, the shell they return to is broken until you run `reset`: no cursor, a blank screen, mouse clicks typed as junk, long lines cut off at the edge. Prompts and full-screen programs also put the terminal in raw mode (echo and line editing off, from `stty`), and one that exits without switching it back leaves a shell that shows nothing you type. cliprobe runs the command under a terminal and, for probes you write, types Ctrl-C after 1 second, as a person would. The keystroke goes through the terminal, so a program in raw mode gets it as a key rather than a signal, just as it would from a keyboard. `--version` and `--help` aren't interrupted; they're judged as they exit. Since 1.6, cliprobe also reads the terminal's settings with `stty -a` just before the program starts and just after it exits, and compares them: line editing (`icanon`), `echo`, `isig`, `iexten`, output processing (`opost`, `onlcr`), `icrnl` and `ixon`. Results:

| Verdict | Meaning                                                                                                                                                                                                   |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Left no mode switched on, either because it never switched one or because it switched each back off (or reset the terminal), and left the terminal's settings as it found them                            |
| `WARN`  | Left one or more on, or switched a setting off and left it off (raw mode); the evidence quotes each sequence that was never undone and its line, and the settings as `stty` flags such as `-icanon -echo` |
| `SKIP`  | Still running 3 seconds after Ctrl-C (REPLs quit on a second one), `--version` or `--help` waited for input, more than 1 MiB of output, or no usable `script` command                                     |

It only warns: a terminal left in the wrong mode is a nuisance you can undo, not a failure of the program's job. Across the top 100 npm CLIs, their watch modes and servers, and popular prompt and spinner libraries (about 300 runs), nothing warned falsely, and one tool really did break the terminal: `taze -I` turns line wrapping off for its progress bars and leaves it off after Ctrl-C.

### control-chars

Put `{fixture}` in the arguments where your command takes a path, for example `npx cliprobe -- ls {fixture}`, `npx cliprobe -- node ./dist/cli.js scan --dir={fixture}` or `npx cliprobe --probe "scan {fixture}" -- my-cli`. cliprobe replaces it with a temporary directory of file names holding escape sequences (one sets the window title, one clears the screen), a C1 control character, a carriage return, a newline and a bidirectional override. It runs the command under a terminal and looks for those characters, unescaped, in what reaches it. A file name that can clear someone's screen or retitle their window is a terminal injection, the same bug class as the `ls`/`find` escaping that GNU coreutils added years ago. Reports show `{fixture}`, never the temporary path, and the directory is removed afterwards. Results:

| Verdict | Meaning                                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PASS`  | Escaped or replaced the control characters (a raw bidi override is mentioned, not judged)                                                         |
| `FAIL`  | Sent an escape sequence from a file name to the terminal unescaped                                                                                |
| `WARN`  | Printed a C1 control, carriage return or newline from a file name unescaped, which can hide or forge output                                       |
| `SKIP`  | No `{fixture}` in the arguments, the command never printed the file names (before the timeout, for one that keeps running), or no usable `script` |

Only the terminal run is judged. Into a pipe, `ls` and `find` print names exactly, by design; that is recorded in the JSON (`details.pipeRaw`) but doesn't affect the verdict. BSD `find` on macOS fails this check: unlike GNU `find`, it prints names raw even to a terminal.

### Info checks

These report an observation with the verdict `INFO` and never fail. They run only when named, for example `--check startup,baseline`. With args after the command, those args are treated as the program (`--probe` adds probes, not a different program): `npx cliprobe --check baseline -- node ./dist/cli.js` probes `node ./dist/cli.js --version`, and so on.

**startup**. The median wall time over 5 runs, after one warm-up, of `<command> --version`, or of the probe exactly as given. It's skipped if that invocation exits non-zero.

**baseline**. Appends `--version`, `--help` and `--cliprobe-unknown-flag` to the probe and describes what scripts and agents rely on: one version line on stdout, help on stdout with exit 0, and a non-zero exit with the message on stderr for a flag the program doesn't know. A program that ignores unknown flags will run its default action (it's stopped after 5 seconds), which is why baseline never runs unless you ask for it.

## Fixing a failure in a Node.js CLI

**closed-pipe** and **write-error:** handle errors on stdout once, near your entry point. A closed pipe (`EPIPE`) means the reader has all it wants, so stop quietly; any other failed write, such as a full disk (`ENOSPC`), lost output, so say so and exit non-zero:

```js
process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  console.error(`my-cli: cannot write output: ${error.message}`);
  process.exit(1);
});
```

**slow-pipe:** don't call `process.exit()` while output may still be on its way to a pipe. Set the exit code and let the program end, or exit from the last write's callback:

```js
process.stdout.write(output);
process.exitCode = 1; // instead of process.exit(1)

// or, when the program must stop here:
process.stdout.write(output, () => process.exit(1));
```

The same handler catches writes made with `console.log`, which otherwise drops a failed write silently and lets the program exit 0.

**color:** decide once, from the stream you write to:

```js
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
```

`util.styleText` makes that decision for you on Node 22.13 and later (its `validateStream` option, on by default), and most color libraries check `isTTY` already, but some turn color on whenever `TERM` allows it or `CI` is set.

**pipe-escapes:** draw spinners, progress bars and prompts only when the stream is a terminal, and print plain lines otherwise:

```js
if (process.stderr.isTTY) {
  startSpinner(); // frames, \r and cursor codes only on a terminal
} else {
  console.error('building...'); // one plain line per step in a pipe
}
```

Most spinner libraries check `isTTY` already. Prompt libraries may not, so check `process.stdin.isTTY` before asking anything (see stdin below).

**stdin:** look at your arguments before reading stdin, so `--help` and `--version` answer at once, and only prompt when stdin is a terminal:

```js
if (process.stdin.isTTY) askTheQuestion();
else useTheDefault(); // or fail with a message saying which flag to pass
```

**ctrl-c:** Node's default already does the right thing, dying by SIGINT. If you add a handler to clean up, finish by dying the same way, and don't throw from it:

```js
process.once('SIGINT', async () => {
  await cleanUp();
  process.kill(process.pid, 'SIGINT'); // the handler is gone, so this ends the process
});
```

That matters to the shell that started you: bash stops a script on Ctrl-C only when the program died by the signal. After an exit with 130 or 0, the script carries on to its next command; 130 at least stops `&&` chains and `set -e`, which 0 doesn't.

**sigterm:** stop what you started before you exit. Pass the signal on to each child and wait for it:

```js
const server = spawn(process.execPath, ['server.js'], { stdio: 'inherit' });
process.once('SIGTERM', () => {
  server.once('exit', () => process.exit(0));
  server.kill('SIGTERM');
});
```

A shell wrapper should `exec` its last command (`sh -c 'exec node server.js'`), so the signal goes straight to it instead of to a shell that dies and leaves it running.

**hangup:** leave SIGHUP alone, as Node's default is to die by it. If you handle it to clean up, finish by exiting, and stop any `detached` child yourself, since the terminal's SIGHUP doesn't reach it:

```js
process.once('SIGHUP', async () => {
  await cleanUp();
  process.kill(process.pid, 'SIGHUP'); // the handler is gone, so this ends the process
});
```

**restore:** switch every mode back off on the way out, including after Ctrl-C. Node runs `exit` handlers on `process.exit()` but not when a signal kills it, so turn SIGINT into an exit, and in raw mode, where Ctrl-C arrives as the key `\x03`, exit on that key too:

```js
process.stdout.write('\x1b[?25l'); // hide the cursor
process.on('exit', () => process.stdout.write('\x1b[?25h')); // and always show it again
process.once('SIGINT', () => process.exit(130));
```

Node switches raw mode (`setRawMode`) back off on its own as it exits, but not when it is killed. In other languages, restore the terminal's settings yourself: in Python, save `termios.tcgetattr(fd)` and put it back with `tcsetattr` in a `finally`, instead of calling `os._exit()` while the terminal is raw.

**control-chars:** escape names (and any other text you didn't write) before printing them for a person. `JSON.stringify` alone isn't enough: it leaves C1 controls and bidi overrides raw.

```js
const shown = name.replace(
  /[\x00-\x1f\x7f-\x9f]/g,
  (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`
);
```

Also escape U+2028, U+2029 and the bidi controls (U+202A to U+202E, U+2066 to U+2069) if names may come from untrusted sources.

## Agent skill

An official [Agent Skill](https://agentskills.io) lets coding agents such as Claude Code, Codex, Gemini CLI and OpenCode use cliprobe on the CLIs they build or review: run every check with the right probes, report each failure with its evidence, propose the fix, and add a CI step. The agents run cliprobe and read its JSON report instead of guessing.

```sh
npx skills add KhaledSaeed18/cliprobe --skill cliprobe
```

Then ask in your own words, for example "check my CLI for pipe and Ctrl-C bugs before I publish it". See [skills/README.md](https://github.com/KhaledSaeed18/cliprobe/blob/main/skills/README.md) for other ways to install it and the evals.

## Safety

cliprobe executes the program you name, so only probe programs you trust. It limits what a probe can touch and cleans up after it:

- **No shell.** The target runs in your current directory, started directly.
- **A minimal environment.** A temporary `HOME` and no tokens from your shell; see [the probe's environment](#the-probes-environment).
- **Only your arguments.** cliprobe passes the arguments you give, after the command or with `--probe`, or `--version` and `--help`, or none with `--bare`. With no command, they come from `cliprobe.config.json` in the current directory, which is data, never code. Only the baseline check, when you name it, adds an unknown flag.
- **No input.** stdin is closed (`/dev/null`); the stdin, ctrl-c and sigterm checks use a pipe that they never write to, and the hangup check a terminal nobody types in. The only input cliprobe ever sends is Ctrl-C, from the ctrl-c and restore checks, SIGTERM, from the sigterm check, and the SIGHUP of a closed terminal, from the hangup check, to probes you write.
- **Nothing left running.** It kills each run's whole process group on timeout, including under a pseudo-terminal. When a program exits, it kills whatever the program left running, in its group or started in another one, in every check. It knows them by their parent, their process group and the temporary `HOME` they inherit, so only a process that leaves all three behind can escape. macOS hides the environment of its own programs (such as `/bin/sleep`), so there one of those, started in another session by a program that exits within 200 ms, is missed too.
- **Clean when interrupted.** If cliprobe itself is stopped by Ctrl-C, SIGTERM or SIGHUP, it first kills the probe it is running and removes its temporary directories and any half-written report file, then exits by the same signal (130, 143 or 129).

It runs on macOS and Linux, including Alpine; the terminal checks need the `script` command (see [Installation](#installation)). Windows isn't supported yet.

### The probe's environment

A probe gets only these variables. Nothing else from your shell reaches it, not even `LC_ALL` or the other `LC_*` variables, so only `LANG` sets the locale:

| Variable             | Value                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `PATH`               | Yours                                                                                                     |
| `LANG`               | Yours, or `C.UTF-8` if you have none                                                                      |
| `HOME`, `TMPDIR`     | A new temporary directory for each run, removed afterwards                                                |
| `TERM`               | `dumb`; `xterm-256color` in color, pipe-escapes and control-chars, and in every run under a terminal      |
| `CI`                 | `1`; unset in color, pipe-escapes and control-chars, so color libraries that force color in CI don't fail |
| `NO_UPDATE_NOTIFIER` | `1`, so update checks stay quiet                                                                          |
| `NO_COLOR`           | `1` in the color check's last run only                                                                    |
| `SHELL`              | `/bin/sh` in runs under a terminal, which `script` needs                                                  |
| `SCRIPT`             | `/dev/null` in runs under a terminal on macOS, set by `script` itself                                     |

The runs under a terminal are color's second and third, hangup's, restore's, and control-chars'.

## FAQ

**Why were ctrl-c, sigterm, hangup and control-chars skipped?** They need probes that a plain `--version` and `--help` run doesn't have: ctrl-c, sigterm and hangup need a command that keeps running, such as a server or a watcher, and control-chars needs one that prints file names from `{fixture}`. Add them with `--probe`, so one run covers every check: `npx cliprobe --probe "serve --port 0" --probe "list {fixture}" -- my-cli`. If the reason adds that the probe exited with a failure code, it never ran as intended: check its arguments, and with `-- node ./cli.js`, name the script in the probe (`--probe "./cli.js serve"`).

**Why was write-error skipped?** It needs `/dev/full`, which only Linux has, so on macOS every probe is skipped. Run cliprobe in CI on a Linux runner or in a container to get its verdict. It is also skipped for a probe that writes nothing to stdout.

**My program works when I run it, so why does a check fail?** cliprobe sets up conditions that are rare by hand: stdout closed before the program starts, a full disk, output into a pipe, stdin that nobody writes to, a minimal environment. Reproduce the failure the way the check's section shows, for example `my-cli --help | head -n 1` for closed-pipe or `my-cli --help | cat -v` for color, and read the evidence in `--json`. If you still believe the verdict is wrong, [open a wrong verdict issue](https://github.com/KhaledSaeed18/cliprobe/issues/new?template=wrong_verdict.yml).

**Why does my program behave differently under cliprobe?** It runs without your shell's variables or your home directory, with `TERM=dumb` and `CI=1` in most checks: [the probe's environment](#the-probes-environment) lists every variable. A program that needs a token or a config file from your home directory sees neither, as on a fresh CI runner.

**How do I stop repeating the probes in every command?** Put them in a [config file](#config-file): `cliprobe.config.json` holds the command, the probes and any findings you accept, and `npx cliprobe` runs it.

**Can I run it from my own tests?** Yes: [`probe()`](#in-your-test-suite) returns the report as an object, with helpers to list what fails and to print it.

**Does a pass mean my CLI has no terminal bugs?** No. Each check tests one behavior, on the probes that ran; a subcommand that wasn't probed wasn't checked. cliprobe reports evidence, not a score, so add a `--probe` for each command your users pipe or interrupt.

**Does it only work for Node.js programs?** No. It tests any command as a black box, whatever it is written in. Only the [fixes](#fixing-a-failure-in-a-nodejs-cli) are specific to Node.js.

**Is it safe to probe any program?** cliprobe runs the program with your privileges, so probing it is like running it. Probe untrusted programs inside a disposable container with networking off, for example `docker run --rm --network none`.

**Does it run on Windows?** Not yet. It runs on macOS and Linux, including Alpine. It may work under WSL, but that isn't tested.

## Contributing

Bug reports and pull requests are welcome. The most useful report is a verdict you believe is wrong: open a [wrong verdict issue](https://github.com/KhaledSaeed18/cliprobe/issues/new?template=wrong_verdict.yml) with the program, its version and the `--format json` report. For a bug in cliprobe itself, an idea for a new check or a gap in these docs, [choose an issue form](https://github.com/KhaledSaeed18/cliprobe/issues/new/choose).

Development needs macOS or Linux, Node.js 22.18 or later and pnpm (the version is pinned in `package.json`):

```sh
pnpm install
pnpm dev --check closed-pipe -- printf hi   # run the CLI from source
pnpm check                                  # everything CI runs
```

[CONTRIBUTING.md](https://github.com/KhaledSaeed18/cliprobe/blob/main/CONTRIBUTING.md) covers the setup, the product rules, adding a check, commit messages and how releases work; [AGENTS.md](https://github.com/KhaledSaeed18/cliprobe/blob/main/AGENTS.md) maps the code. Every `feat` or `fix` merged to `main` is released to npm.

Everyone taking part follows the [Code of Conduct](https://github.com/KhaledSaeed18/cliprobe/blob/main/CODE_OF_CONDUCT.md). Report security vulnerabilities privately, as [SECURITY.md](https://github.com/KhaledSaeed18/cliprobe/blob/main/SECURITY.md) describes, and accessibility barriers as [ACCESSIBILITY.md](https://github.com/KhaledSaeed18/cliprobe/blob/main/ACCESSIBILITY.md) describes.

## License

[MIT](https://github.com/KhaledSaeed18/cliprobe/blob/main/LICENSE), by [Khaled Saeed](https://github.com/KhaledSaeed18).
