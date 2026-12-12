import { adminJson } from '#lib/server/admin/http.ts';
import { runBackup } from '#lib/server/offsite/offsite.ts';
import type { RequestHandler } from './$types';

/** Runs the nightly backup now (local snapshots, then R2 if configured). */
export const POST: RequestHandler = () => adminJson(() => runBackup());
