import { adminJson } from '#lib/server/admin/http.ts';
import { deleteBackup, listBackups } from '#lib/server/admin/backups.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = ({ params }) =>
	adminJson(async () => {
		await deleteBackup(params.name);
		return listBackups();
	});
