import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { closeSync, constants, existsSync, fstatSync, openSync, readSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import {
    type GroupMember,
    killAll,
    pidsWithHome,
    possibleOrphans,
    type ProcessInfo,
    processTable,
    processTableAsync,
    ProcessTree,
} from './group.ts';
import { onInterrupt } from './interrupt.ts';
import { sandbox } from './sandbox.ts';
import { notAProgram, shellFallbackError } from './which.ts';

const STDERR_CAP = 64 * 1024;

/** A device on Linux that accepts no data: every write to it fails with ENOSPC. */
export const DEV_FULL = '/dev/full';

/** Whether this system has /dev/full (Linux does; macOS doesn't). */
export const hasDevFull = (): boolean => existsSync(DEV_FULL);
const STDOUT_CAP = 1024 * 1024;

/**
 * What a pipe holds before a write to it has to wait: 64 KiB on Linux and on
 * macOS. Output up to this size is in the pipe before any reader is needed.
 */
export const PIPE_CAPACITY: number = 64 * 1024;

/**
 * The most a run may write to the file that is its stdout. A program that
 * passes it (`yes`, a log that never ends) is killed, so the disk can't fill.
 */
export const FILE_STDOUT_CAP: number = 64 * 1024 * 1024;
/** How often the size of that file is read. */
const FILE_POLL_MS = 20;

/** How long a slowly read pipe is left unread, unless the program exits first. */
export const SLOW_READ_MS = 500;

export interface RunOptions {
    /** Make stdout a pipe whose read end is already closed. */
    closedStdout?: boolean;
    /**
     * Make stdout /dev/full, where every write fails with ENOSPC, as on a full
     * disk. Linux only: check `hasDevFull()` first.
     */
    fullStdout?: boolean;
    /**
     * Make stdout a regular file, where a write never waits for a reader, so all
     * of the output arrives however the program exits.
     */
    fileStdout?: boolean;
    /**
     * Make stdout a pipe that nobody reads until the program exits or
     * SLOW_READ_MS pass, as a pager or a busy consumer does: what the program
     * had not yet written when it exited is lost.
     */
    slowStdout?: boolean;
    /** Kill the whole process group after this many milliseconds. */
    timeout: number;
    /** Changes to the minimal environment; `undefined` removes a variable. */
    env?: Readonly<Record<string, string | undefined>>;
    /**
     * Another process group that belongs to the run, read when it is needed: the
     * program's own under a pseudo-terminal, where the spawned process is script(1).
     */
    extraGroup?: () => number | undefined;
    /**
     * Send this signal after a delay: to the process group, as a terminal does on
     * Ctrl-C, or with `to: 'process'` to the program alone, as `kill <pid>`,
     * `docker stop` and process managers do. Not sent if the program has already exited.
     */
    signal?: { name: NodeJS.Signals; afterMs: number; to?: 'group' | 'process' };
    /**
     * Once the program exits, how long the processes it left running (in its
     * group, or started by it in another one) get to finish on their own before
     * they are killed. Checks that report them in `leftRunning` give them longer
     * than the default, AFTER_EXIT_GRACE_MS.
     */
    leftoversMs?: number;
    /**
     * What stdin is: 'null' (/dev/null, the default), 'open' (a pipe that nobody
     * writes to and that stays open, as agents and CI runners often leave it), or
     * a pipe closed after a delay.
     */
    stdin?: 'null' | 'open' | { closeAfterMs: number };
}

export interface RunResult {
    /** Total bytes written to stdout. */
    stdoutBytes: number;
    /** The first 1 MiB of stdout. */
    stdout: Buffer;
    stderr: string;
    timedOut: boolean;
    /** With `fileStdout`: it wrote more than FILE_STDOUT_CAP, and was killed if still running. */
    overflowed?: boolean;
    exitCode: number | null;
    signal: NodeJS.Signals | null;
    spawnError?: string;
    /**
     * Wall time from spawn to the program's own exit, in milliseconds, not
     * counting the wait for what it left behind.
     */
    durationMs: number;
    /** When `options.signal` was sent, in milliseconds after spawn; absent if it was not. */
    signalSentMs?: number;
    /** Length of `stderr` when the signal was sent, to tell output before it from after. */
    stderrAtSignal?: number;
    /**
     * Processes it left running once it exited (before the timeout), in its group
     * or started by it, that had not finished `leftoversMs` later. All are killed.
     */
    leftRunning?: GroupMember[];
}

type Outcome = Pick<RunResult, 'exitCode' | 'signal' | 'spawnError'>;

/** How long what a program left running gets to finish on its own, by default. */
export const AFTER_EXIT_GRACE_MS = 250;

/**
 * The longest delay setTimeout takes (2^31 - 1 ms, about 24.8 days). Node turns
 * anything longer into 1 ms, which would kill every probe at once.
 */
export const MAX_TIMEOUT_MS: number = 2 ** 31 - 1;

/** How often the process table is read while the program runs, to learn its descendants. */
const TREE_POLL_MS = 200;
/** How long to wait for the output pipes to close once everything the run started is gone. */
const CLOSE_WAIT_MS = 1000;
/** How often to look for leftovers while waiting for them to finish. */
const LEFTOVER_POLL_MS = 50;

const delay = (ms: number): Promise<void> =>
    new Promise((resolve) => {
        setTimeout(resolve, ms);
    });

/**
 * Runs one invocation. With `closedStdout`, stdout is the write end of a FIFO
 * whose read end is closed before the program starts, so its first write to
 * stdout fails (EPIPE, or SIGPIPE for programs that keep the default handler).
 * With `fullStdout`, stdout is /dev/full, so every write fails with ENOSPC.
 */
export function run(
    command: string,
    args: readonly string[],
    {
        closedStdout = false,
        fullStdout = false,
        fileStdout = false,
        slowStdout = false,
        timeout,
        env: overrides = {},
        extraGroup,
        signal,
        stdin = 'null',
        leftoversMs = AFTER_EXIT_GRACE_MS,
    }: RunOptions
): Promise<RunResult> {
    const { dir, env: base } = sandbox();
    const env: Record<string, string> = { ...base };
    for (const [key, value] of Object.entries(overrides)) {
        if (value === undefined) delete env[key];
        else env[key] = value;
    }
    let stdoutFd: number | 'pipe' = 'pipe';
    if (closedStdout) {
        const fifo = join(dir, 'stdout.fifo');
        execFileSync('mkfifo', [fifo]);
        const reader = openSync(fifo, constants.O_RDONLY | constants.O_NONBLOCK);
        stdoutFd = openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK);
        closeSync(reader);
    } else if (fullStdout) {
        stdoutFd = openSync(DEV_FULL, 'w');
    } else if (fileStdout) {
        stdoutFd = openSync(join(dir, 'stdout'), 'w+');
    }
    // The slow pipe is a FIFO: on Linux the pipe a shell makes, with its 64 KiB (on
    // macOS it holds 8 KiB, less than a shell's pipe, which changes how much arrives
    // but not whether output is lost). Node's own stdio pipes start reading at once,
    // and are socket pairs that hold more on Linux.
    let slowFd: number | undefined;
    if (slowStdout) {
        const fifo = join(dir, 'stdout.fifo');
        execFileSync('mkfifo', [fifo]);
        const first = openSync(fifo, constants.O_RDONLY | constants.O_NONBLOCK);
        // Blocking ends, as a shell gives a program and its reader; with the other
        // end open, neither open waits.
        stdoutFd = openSync(fifo, constants.O_WRONLY);
        slowFd = openSync(fifo, constants.O_RDONLY);
        closeSync(first);
    }

    return new Promise((resolve) => {
        let stdoutBytes = 0;
        const stdoutChunks: Buffer[] = [];
        let stderr = '';
        let timedOut = false;
        let overflowed = false;
        let finished = false;
        let exited = false;
        let signalSentMs: number | undefined;
        let stderrAtSignal: number | undefined;
        let leftRunning: GroupMember[] | undefined;
        let exitMs: number | undefined;
        let tree: ProcessTree | undefined;
        let pollTimer: NodeJS.Timeout | undefined;
        const start = performance.now();
        const groups = (): number[] => {
            const extra = extraGroup?.();
            return [
                ...(child?.pid === undefined ? [] : [child.pid]),
                ...(extra === undefined ? [] : [extra]),
            ];
        };
        /** Kills everything the run started, from a fresh look at the process table. */
        const killRun = (): void => {
            if (tree) killAll(tree.running(lookForOrphans(processTable())), groups());
        };
        const since = Date.now();
        /**
         * Finds in `table` what no snapshot linked to the program, by the temporary HOME
         * it inherited: a detached child of a program that exited right after starting it.
         */
        const lookForOrphans = (table: ProcessInfo[]): ProcessInfo[] => {
            tree?.adopt(table, pidsWithHome(dir, possibleOrphans(table, since)));
            return table;
        };
        // If cliprobe itself is stopped, nothing it started may outlive it.
        const unregister = onInterrupt(() => {
            killRun();
            rmSync(dir, { recursive: true, force: true });
        });
        // A failed spawn emits both "error" and "close"; clean up and resolve once.
        const finish = (outcome: Outcome): void => {
            if (finished) return;
            finished = true;
            clearInterval(pollTimer);
            unregister();
            let stdout = Buffer.concat(stdoutChunks).subarray(0, STDOUT_CAP);
            if (fileStdout && typeof stdoutFd === 'number') {
                stdoutBytes = fstatSync(stdoutFd).size;
                // A fast writer can pass the cap and exit between two looks at the file.
                overflowed ||= stdoutBytes > FILE_STDOUT_CAP;
                stdout = Buffer.alloc(Math.min(stdoutBytes, STDOUT_CAP));
                readSync(stdoutFd, stdout, 0, stdout.length, 0);
            }
            if (typeof stdoutFd === 'number' && !writeEndClosed) closeSync(stdoutFd);
            if (slowFd !== undefined) closeSync(slowFd);
            reader?.kill('SIGKILL');
            rmSync(dir, { recursive: true, force: true });
            resolve({
                stdoutBytes,
                stdout,
                stderr,
                timedOut,
                ...(overflowed ? { overflowed } : {}),
                durationMs: exitMs ?? Math.round(performance.now() - start),
                ...(signalSentMs === undefined
                    ? {}
                    : { signalSentMs, stderrAtSignal: stderrAtSignal ?? 0 }),
                ...(leftRunning === undefined ? {} : { leftRunning }),
                ...outcome,
            });
        };
        let writeEndClosed = false;
        /** Closes cliprobe's copy of the FIFO's write end, so the reader sees its end. */
        const closeWriteEnd = (): void => {
            if (!slowStdout || typeof stdoutFd !== 'number' || writeEndClosed) return;
            writeEndClosed = true;
            closeSync(stdoutFd);
        };
        let reader: ChildProcess | undefined;
        let child: ChildProcess | undefined;
        try {
            // Runs in the caller's directory, as if typed there, so relative paths such as
            // `node ./dist/cli.js` work. HOME and TMPDIR point at a throwaway directory.
            child = spawn(command, [...args], {
                env,
                stdio: [stdin === 'null' ? 'ignore' : 'pipe', stdoutFd, 'pipe'],
                detached: true,
            });
        } catch (error) {
            finish({ exitCode: null, signal: null, spawnError: spawnMessage(command, error) });
            return;
        }
        const proc = child;
        closeWriteEnd();
        // The end of stdout: of the program's pipe, or of the FIFO's reader.
        let onEnded: (() => void) | undefined;
        const outputEnded = new Promise<void>((resolveEnd) => {
            onEnded = resolveEnd;
        });
        const resolveEnded = (): void => onEnded?.();
        const listen = (stream: Readable | null): void => {
            if (stream === null) {
                resolveEnded();
                return;
            }
            stream.on('data', (chunk: Buffer) => {
                if (stdoutBytes < STDOUT_CAP) stdoutChunks.push(chunk);
                stdoutBytes += chunk.length;
            });
            // A read error ends the output too.
            stream.once('close', resolveEnded);
            stream.once('error', resolveEnded);
        };
        /**
         * Starts reading the slow pipe: `cat` reads the FIFO and cliprobe reads `cat`,
         * since Node can't read a FIFO as a stream on macOS (kqueue stops reporting it).
         */
        const startReading = (): void => {
            if (slowFd === undefined) return;
            const fd = slowFd;
            slowFd = undefined;
            reader = spawn('cat', [], { stdio: [fd, 'pipe', 'ignore'] });
            closeSync(fd);
            reader.once('error', resolveEnded);
            listen(reader.stdout);
        };
        if (!slowStdout) listen(proc.stdout);
        const readTimer = slowStdout ? setTimeout(startReading, SLOW_READ_MS) : undefined;
        if (proc.pid !== undefined) {
            tree = new ProcessTree(proc.pid, groups);
            // Children that leave the program's group are only linked to it by their
            // parent PID, which changes once the program exits: note them while it runs.
            let polling = false;
            pollTimer = setInterval(() => {
                if (polling || exited) return;
                polling = true;
                void (async () => {
                    const table = await processTableAsync();
                    polling = false;
                    if (!exited) tree?.record(table);
                })();
            }, TREE_POLL_MS);
        }
        const recordTree = (): void => {
            tree?.record(processTable());
        };
        const timer = setTimeout(
            () => {
                timedOut = true;
                recordTree();
                killRun();
                // A check may add a margin to --timeout; that must not overflow to 1 ms.
            },
            Math.min(timeout, MAX_TIMEOUT_MS)
        );
        const sizeTimer =
            fileStdout && typeof stdoutFd === 'number'
                ? setInterval(() => {
                      if (exited || overflowed || typeof stdoutFd !== 'number') return;
                      if (fstatSync(stdoutFd).size <= FILE_STDOUT_CAP) return;
                      overflowed = true;
                      recordTree();
                      killRun();
                  }, FILE_POLL_MS)
                : undefined;
        const signalTimer =
            signal &&
            setTimeout(() => {
                if (exited || proc.pid === undefined) return;
                // The last look while the program runs: what it started so far.
                recordTree();
                signalSentMs = Math.round(performance.now() - start);
                stderrAtSignal = stderr.length;
                try {
                    process.kill(signal.to === 'process' ? proc.pid : -proc.pid, signal.name);
                } catch {
                    // Exited in the meantime.
                }
            }, signal.afterMs);
        // stdin is only ever closed, never written, and destroy() closes it without a
        // write, so a program that already exited can't make it fail with EPIPE.
        const closeTimer =
            typeof stdin === 'object'
                ? setTimeout(() => proc.stdin?.destroy(), stdin.closeAfterMs)
                : undefined;
        let closed = false;
        let onClosed: (() => void) | undefined;
        const outputClosed = new Promise<void>((resolveClosed) => {
            onClosed = resolveClosed;
        });
        proc.on('exit', (exitCode, exitSignal) => {
            exited = true;
            exitMs = Math.round(performance.now() - start);
            // The program is judged on its own exit: the timeout no longer applies, and
            // what it left behind, which may hold the output pipes open, is killed.
            clearTimeout(timer);
            clearTimeout(signalTimer);
            clearTimeout(closeTimer);
            clearTimeout(readTimer);
            clearInterval(sizeTimer);
            clearInterval(pollTimer);
            // What it wrote before it exited is still in the pipe: read it now.
            startReading();
            tree?.programExited();
            // An open stdin pipe must not keep cliprobe itself running.
            proc.stdin?.destroy();
            void (async () => {
                if (tree) {
                    const left = await watchLeftovers(
                        tree,
                        timedOut || overflowed ? 0 : leftoversMs,
                        lookForOrphans(processTable())
                    );
                    killAll(left, groups());
                    leftRunning = left.map((p) => ({ pid: p.pid, command: p.command }));
                }
                if (!closed || slowStdout) {
                    let giveUp: NodeJS.Timeout | undefined;
                    const gaveUp = new Promise<void>((resolveWait) => {
                        giveUp = setTimeout(resolveWait, CLOSE_WAIT_MS);
                    });
                    await Promise.race([Promise.all([outputClosed, outputEnded]), gaveUp]);
                    // A pending timer would keep cliprobe running after its report.
                    clearTimeout(giveUp);
                }
                // Something the run could not see still holds the pipes: stop reading.
                proc.stdout?.destroy();
                reader?.stdout?.destroy();
                proc.stderr?.destroy();
                // A file Linux can't execute was run by /bin/sh instead: it never started.
                const notRun =
                    timedOut || overflowed
                        ? undefined
                        : shellFallbackError(command, exitCode, stderr);
                finish({
                    exitCode,
                    signal: exitSignal,
                    ...(notRun === undefined ? {} : { spawnError: notRun }),
                });
            })();
        });
        proc.stderr?.on('data', (chunk: Buffer) => {
            if (stderr.length < STDERR_CAP) stderr += chunk.toString('utf8');
        });
        proc.on('error', (error) => {
            clearTimeout(timer);
            clearTimeout(signalTimer);
            clearTimeout(readTimer);
            clearInterval(sizeTimer);
            finish({ exitCode: null, signal: null, spawnError: spawnMessage(command, error) });
        });
        proc.on('close', () => {
            closed = true;
            onClosed?.();
        });
    });
}

/** Why spawn() failed; "spawn ENOEXEC" names neither the file nor the problem. */
function spawnMessage(command: string, error: unknown): string {
    if (!(error instanceof Error)) return String(error);
    return 'code' in error && error.code === 'ENOEXEC'
        ? notAProgram(command, 'exec format error')
        : error.message;
}

/**
 * Waits up to `ms` for what the program left running to finish on its own, as
 * children stopped by their parent take a moment to exit, and returns what is
 * still running then. `first` is the process table at the exit.
 */
async function watchLeftovers(
    tree: ProcessTree,
    ms: number,
    first: readonly ProcessInfo[]
): Promise<ProcessInfo[]> {
    const deadline = performance.now() + ms;
    let left = tree.running(first);
    while (left.length > 0 && performance.now() < deadline) {
        await delay(LEFTOVER_POLL_MS);
        left = tree.running(processTable());
    }
    return left;
}
