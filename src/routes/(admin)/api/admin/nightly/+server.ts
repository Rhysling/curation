import { adminJson } from '#lib/server/admin/http.ts';
import { readLastRun, runBackup } from '#lib/server/admin/nightly.ts';
import type { RequestHandler } from './$types';

/** The last nightly backup run (null if none yet). */
export const GET: RequestHandler = () => adminJson(readLastRun);

/** Runs the nightly backup now. */
export const POST: RequestHandler = () => adminJson(() => runBackup());
