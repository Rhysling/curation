import { adminJson, InputError } from '#lib/server/admin/http.ts';
import { getTrafficDb } from '#lib/server/traffic/db.ts';
import { intervalParam, rangeParams } from '#lib/server/traffic/params.ts';
import { getTimeSeries, TooManyBucketsError } from '#lib/server/traffic/reports.ts';
import type { RequestHandler } from './$types';

/** ?from&to&tzOffsetMin&interval=hour|day|month → zero-filled points. */
export const GET: RequestHandler = ({ url }) =>
	adminJson(() => {
		const { from, to, tzOffsetMin } = rangeParams(url.searchParams);
		const interval = intervalParam(url.searchParams);
		try {
			return getTimeSeries(getTrafficDb(), from, to, tzOffsetMin, interval);
		} catch (e) {
			if (e instanceof TooManyBucketsError) throw new InputError('Too many buckets; use a longer interval.');
			throw e;
		}
	});
