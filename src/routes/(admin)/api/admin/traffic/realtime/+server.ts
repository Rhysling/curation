import { adminJson } from '#lib/server/admin/http.ts';
import { getTrafficDb } from '#lib/server/traffic/db.ts';
import { getRealtimeVisitors } from '#lib/server/traffic/reports.ts';
import type { RequestHandler } from './$types';

/** Visitors in the last 5 minutes. */
export const GET: RequestHandler = () =>
	adminJson(() => ({ visitors: getRealtimeVisitors(getTrafficDb(), Date.now()) }));
