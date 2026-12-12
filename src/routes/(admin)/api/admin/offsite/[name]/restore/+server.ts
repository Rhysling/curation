import { adminJson } from '#lib/server/admin/http.ts';
import { listBackups } from '#lib/server/admin/backups.ts';
import { restoreOffsiteBackup } from '#lib/server/offsite/offsite.ts';
import type { RequestHandler } from './$types';

/** Restores a database from R2 (the live one is backed up locally first). Returns the local list. */
export const POST: RequestHandler = ({ params }) =>
	adminJson(async () => {
		await restoreOffsiteBackup(params.name);
		return listBackups();
	});
