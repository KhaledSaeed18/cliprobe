/** Why a run could not start; `ProbeError.code`. */
export type ProbeErrorCode = 'USAGE' | 'COMMAND' | 'PLATFORM';

/**
 * A run that could not start, which the CLI reports with exit 2: a mistake in the
 * options or the config file (`USAGE`), a command that can't be run (`COMMAND`),
 * or a system it can't run on, such as Windows or one without a usable temporary
 * folder (`PLATFORM`). A program that runs and fails a check is not an error: that
 * is a result in the report.
 */
export class ProbeError extends Error {
    override readonly name: string = 'ProbeError';
    readonly code: ProbeErrorCode;

    constructor(code: ProbeErrorCode, message: string) {
        super(message);
        this.code = code;
    }
}

/** A mistake in how cliprobe was called, or in its config file. */
export class UsageError extends ProbeError {
    constructor(message: string) {
        super('USAGE', message);
    }
}
