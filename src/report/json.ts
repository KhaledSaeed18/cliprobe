import { safeJson } from '../core/safe.ts';
import { SCHEMA_VERSION, toJsonReport } from './public.ts';
import type { Report } from './types.ts';

export { SCHEMA_VERSION };

/** The report as JSON text, with everything a terminal could act on escaped. */
export function formatJson(report: Report): string {
    return safeJson(toJsonReport(report)) + '\n';
}
