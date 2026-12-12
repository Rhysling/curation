import { adminJson } from '#lib/server/admin/http.ts';
import { getStore, listOffsiteBackups, readLastRun } from '#lib/server/offsite/offsite.ts';
import type { RequestHandler } from './$types';

/** Whether R2 is configured, the last nightly run, and the database backups in R2. */
export const GET: RequestHandler = () =>
	adminJson(async () => {
		const configured = !!getStore();
		let backups: { name: string; size: number }[] = [];
		let error = '';
		if (configured)
			try {
				backups = await listOffsiteBackups();
			} catch (e) {
				error = e instanceof Error ? e.message : String(e);
			}
		return { configured, lastRun: await readLastRun(), backups, error };
	});
