import { adminJson } from '#lib/server/admin/http.ts';
import { getTrafficDb } from '#lib/server/traffic/db.ts';
import { rangeParams } from '#lib/server/traffic/params.ts';
import { getSummary } from '#lib/server/traffic/reports.ts';
import type { RequestHandler } from './$types';

/** ?from&to&tzOffsetMin → { current, previous } stats. */
export const GET: RequestHandler = ({ url }) =>
	adminJson(() => {
		const { from, to } = rangeParams(url.searchParams);
		return getSummary(getTrafficDb(), from, to);
	});
