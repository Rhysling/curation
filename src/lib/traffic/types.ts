/* Traffic report shapes, shared by the report endpoints and the Traffic page. */

/** Half-open [from, to) in unix ms; tzOffsetMin = the viewer's minutes east of UTC. */
export type TrafficRange = { from: number; to: number; tzOffsetMin: number };

export type TrafficRangeKey = '24h' | '7d' | '30d' | '90d' | '12m';

export const INTERVALS = ['hour', 'day', 'month'] as const;
export type TrafficInterval = (typeof INTERVALS)[number];

export type TrafficStats = {
	visitors: number;
	visits: number;
	pageviews: number;
	/** 0..1 */
	bounceRate: number;
	avgVisitMs: number;
};

export type TrafficSummary = { current: TrafficStats; previous: TrafficStats };

/** t = bucket start, unix ms */
export type TrafficPoint = { t: number; visitors: number; pageviews: number };

export type TrafficBreakdownRow = { key: string; visitors: number; pageviews: number };

export const DIMENSIONS = [
	'page',
	'entry',
	'picture',
	'keyword',
	'referrer',
	'utmSource',
	'utmMedium',
	'utmCampaign',
	'browser',
	'os',
	'device',
	'screen',
	'lang',
	'country'
] as const;
export type TrafficDimension = (typeof DIMENSIONS)[number];

export type TrafficRealtime = { visitors: number };
