import { adminJson } from '#lib/server/admin/http.ts';
import { backupNow, listBackups } from '#lib/server/admin/backups.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => adminJson(listBackups);

/** Backs up curation.db now; returns the new list. */
export const POST: RequestHandler = () =>
	adminJson(async () => {
		await backupNow();
		return listBackups();
	});
