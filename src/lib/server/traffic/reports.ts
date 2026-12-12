import type {
	TrafficBreakdownRow,
	TrafficDimension,
	TrafficInterval,
	TrafficPoint,
	TrafficStats
} from '#lib/traffic/types.ts';
import type { TrafficDb } from './db.ts';

/*
	Admin traffic reports, ported from the .NET TrafficSqliteDb / TrafficController.
	Every value is a parameter; the only SQL built from text is from the fixed DIMENSION_SQL map.
*/

const HOUR = 3_600_000;
const DAY = 86_400_000;
export const MAX_BUCKETS = 1000;

const PAGEVIEWS_IN_RANGE = `EventType = 'pageview' AND Ts >= @from AND Ts < @to`;

export const getStats = (db: TrafficDb, from: number, to: number): TrafficStats => {
	const { visitors } = db
		.prepare(`SELECT COUNT(DISTINCT VisitorHash) AS visitors FROM Events WHERE ${PAGEVIEWS_IN_RANGE}`)
		.get({ from, to }) as { visitors: number };
	const s = db
		.prepare(
			`WITH s AS (
			   SELECT SessionId, COUNT(*) AS Pv, MIN(Ts) AS StartTs, MAX(Ts + COALESCE(DurationMs, 0)) AS EndTs
			   FROM Events WHERE ${PAGEVIEWS_IN_RANGE}
			   GROUP BY SessionId)
			 SELECT COUNT(*) AS visits,
			        COALESCE(SUM(Pv), 0) AS pageviews,
			        COALESCE(AVG(CASE WHEN Pv = 1 THEN 1.0 ELSE 0 END), 0) AS bounceRate,
			        COALESCE(AVG(EndTs - StartTs), 0) AS avgVisitMs
			 FROM s`
		)
		.get({ from, to }) as Omit<TrafficStats, 'visitors'>;
	return { visitors, ...s, avgVisitMs: Math.round(s.avgVisitMs) };
};

/** Current range and the equally long range just before it. */
export const getSummary = (db: TrafficDb, from: number, to: number) => ({
	current: getStats(db, from, to),
	previous: getStats(db, from - (to - from), from)
});

const floorDiv = (a: number, b: number) => Math.floor(a / b);

export class TooManyBucketsError extends Error {}

/** Zero-filled series, one point per bucket from the one holding `from` to the one holding `to - 1`. */
export const getTimeSeries = (
	db: TrafficDb,
	from: number,
	to: number,
	tzOffsetMin: number,
	interval: TrafficInterval
): TrafficPoint[] => {
	const offMs = tzOffsetMin * 60_000;
	const points: TrafficPoint[] = [];

	if (interval === 'month') {
		const start = new Date(from + offMs);
		const end = new Date(to - 1 + offMs);
		const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1;
		if (months > MAX_BUCKETS) throw new TooManyBucketsError();

		const rows = db
			.prepare(
				`SELECT strftime('%Y-%m', (Ts + @off) / 1000, 'unixepoch') AS m,
				        COUNT(DISTINCT VisitorHash) AS visitors, COUNT(*) AS pageviews
				 FROM Events WHERE ${PAGEVIEWS_IN_RANGE} GROUP BY m`
			)
			.all({ from, to, off: offMs }) as { m: string; visitors: number; pageviews: number }[];
		const byMonth = new Map(rows.map((r) => [r.m, r]));

		for (let i = 0; i < months; i++) {
			const m = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1);
			const r = byMonth.get(new Date(m).toISOString().slice(0, 7));
			points.push({ t: m - offMs, visitors: r?.visitors ?? 0, pageviews: r?.pageviews ?? 0 });
		}
		return points;
	}

	const bucket = interval === 'hour' ? HOUR : DAY;
	const first = floorDiv(from + offMs, bucket) * bucket - offMs;
	const last = floorDiv(to - 1 + offMs, bucket) * bucket - offMs;
	if ((last - first) / bucket + 1 > MAX_BUCKETS) throw new TooManyBucketsError();

	// Parameters arrive as REAL, so cast for integer division (truncates; Ts + offset is positive).
	const rows = db
		.prepare(
			`SELECT ((Ts + CAST(@off AS INTEGER)) / CAST(@bucket AS INTEGER)) * @bucket - @off AS t,
			        COUNT(DISTINCT VisitorHash) AS visitors, COUNT(*) AS pageviews
			 FROM Events WHERE ${PAGEVIEWS_IN_RANGE} GROUP BY t`
		)
		.all({ from, to, off: offMs, bucket }) as TrafficPoint[];
	const byT = new Map(rows.map((r) => [r.t, r]));

	for (let t = first; t <= last; t += bucket) {
		const r = byT.get(t);
		points.push({ t, visitors: r?.visitors ?? 0, pageviews: r?.pageviews ?? 0 });
	}
	return points;
};

// Request text never reaches SQL: dimensions map to these fixed fragments.
const DIMENSION_SQL: Record<TrafficDimension, [key: string, extra: string]> = {
	page: ['Path', ''],
	entry: ['Path', 'AND IsEntry = 1'],
	picture: ['PicSlug', 'AND PicSlug IS NOT NULL'],
	keyword: ['Keyword', 'AND Keyword IS NOT NULL'],
	referrer: ["COALESCE(ReferrerHost, '(direct)')", 'AND IsEntry = 1'],
	utmSource: ['UtmSource', 'AND UtmSource IS NOT NULL'],
	utmMedium: ['UtmMedium', 'AND UtmMedium IS NOT NULL'],
	utmCampaign: ['UtmCampaign', 'AND UtmCampaign IS NOT NULL'],
	browser: ["COALESCE(Browser, 'Unknown')", ''],
	os: ["COALESCE(Os, 'Unknown')", ''],
	device: ["COALESCE(DeviceType, 'Unknown')", ''],
	screen: ["COALESCE(ScreenBucket, 'Unknown')", ''],
	lang: ["COALESCE(Lang, 'Unknown')", ''],
	country: ['Country', 'AND Country IS NOT NULL']
};

export const isDimension = (d: string | null): d is TrafficDimension => !!d && Object.hasOwn(DIMENSION_SQL, d);

export const getBreakdown = (
	db: TrafficDb,
	from: number,
	to: number,
	dimension: TrafficDimension,
	limit: number
): TrafficBreakdownRow[] => {
	const [key, extra] = DIMENSION_SQL[dimension];
	return (
		db
			.prepare(
				`SELECT ${key} AS key, COUNT(DISTINCT VisitorHash) AS visitors, COUNT(*) AS pageviews
				 FROM Events WHERE ${PAGEVIEWS_IN_RANGE} ${extra}
				 GROUP BY key ORDER BY visitors DESC, pageviews DESC LIMIT @limit`
			)
			.all({ from, to, limit }) as { key: string | null; visitors: number; pageviews: number }[]
	).map((r) => ({ ...r, key: r.key ?? '' }));
};

/** Visitors seen in the last 5 minutes. */
export const getRealtimeVisitors = (db: TrafficDb, now: number): number =>
	(
		db.prepare('SELECT COUNT(DISTINCT VisitorHash) AS n FROM Events WHERE Ts >= ?').get(now - 300_000) as {
			n: number;
		}
	).n;
