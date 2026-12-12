import { adminJson } from '#lib/server/admin/http.ts';
import { backupNow, DB_KINDS, listBackups } from '#lib/server/admin/backups.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => adminJson(listBackups);

/** Backs up every database (curation.db, traffic.db) now; returns the new list. */
export const POST: RequestHandler = () =>
	adminJson(async () => {
		for (const kind of DB_KINDS) await backupNow(kind);
		return listBackups();
	});
