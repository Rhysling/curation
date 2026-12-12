import { adminJson } from '#lib/server/admin/http.ts';
import { getTrafficDb } from '#lib/server/traffic/db.ts';
import { dimensionParam, limitParam, rangeParams } from '#lib/server/traffic/params.ts';
import { getBreakdown } from '#lib/server/traffic/reports.ts';
import type { RequestHandler } from './$types';

/** ?from&to&dimension&limit=50 → rows by visitors, then pageviews. */
export const GET: RequestHandler = ({ url }) =>
	adminJson(() => {
		const q = url.searchParams;
		const { from, to } = rangeParams(q);
		return getBreakdown(getTrafficDb(), from, to, dimensionParam(q), limitParam(q));
	});
