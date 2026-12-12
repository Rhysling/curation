import { adminJson } from '#lib/server/admin/http.ts';
import { listBackups, restoreBackup } from '#lib/server/admin/backups.ts';
import type { RequestHandler } from './$types';

/** Replaces the live database with this backup, after backing up the live one. */
export const POST: RequestHandler = ({ params }) =>
	adminJson(async () => {
		await restoreBackup(params.name);
		return listBackups();
	});
