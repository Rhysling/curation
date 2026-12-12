import { beforeEach, describe, expect, it } from 'vitest';
import { openTrafficDb, type TrafficDb } from './db.ts';
import { getBreakdown, getRealtimeVisitors, getSummary, getTimeSeries, isDimension, TooManyBucketsError } from './reports.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const D0 = Date.UTC(2026, 10, 1); // Nov 1 2026, 00:00 UTC

let db: TrafficDb;
let id = 0;

type Pv = { ts: number; visitor: string; session: string; path?: string; dur?: number; entry?: boolean; ref?: string | null; browser?: string | null; type?: string };
const add = (p: Pv) =>
	db
		.prepare(
			`INSERT INTO Events (Ts, EventType, PageviewId, VisitorHash, SessionId, Path, IsEntry, ReferrerHost, Browser, DurationMs)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(p.ts, p.type ?? 'pageview', `pv${++id}`, p.visitor, p.session, p.path ?? '/curation', p.entry ? 1 : 0, p.ref ?? null, p.browser ?? null, p.dur ?? null);

beforeEach(() => {
	db = openTrafficDb(':memory:');
	// Day 0: visitor A, session s1 with 2 pageviews (0 and +60s, 30s on the last); visitor B, one bounce.
	add({ ts: D0 + HOUR, visitor: 'A', session: 's1', entry: true, ref: 'google.com' });
	add({ ts: D0 + HOUR + 60_000, visitor: 'A', session: 's1', path: '/picture', dur: 30_000 });
	add({ ts: D0 + 5 * HOUR, visitor: 'B', session: 's2', entry: true, browser: 'Firefox' });
	// Day 2: visitor A again (new session).
	add({ ts: D0 + 2 * DAY + HOUR, visitor: 'A', session: 's3', entry: true });
	// The day before D0 (previous period for a 3-day range is D0-3d..D0).
	add({ ts: D0 - HOUR, visitor: 'C', session: 's0', entry: true });
	// Non-pageview rows never count.
	add({ ts: D0 + HOUR, visitor: 'Z', session: 'sz', type: 'event' });
});

describe('summary', () => {
	it('counts visitors, visits, pageviews, bounce rate and visit length', () => {
		const { current, previous } = getSummary(db, D0, D0 + 3 * DAY);
		expect(current).toEqual({ visitors: 2, visits: 3, pageviews: 4, bounceRate: 2 / 3, avgVisitMs: Math.round(90_000 / 3) });
		expect(previous).toMatchObject({ visitors: 1, visits: 1, pageviews: 1, bounceRate: 1 });
	});

	it('is all zeros for an empty range', () => {
		expect(getSummary(db, D0 + 10 * DAY, D0 + 11 * DAY).current).toEqual({ visitors: 0, visits: 0, pageviews: 0, bounceRate: 0, avgVisitMs: 0 });
	});
});

describe('time series', () => {
	it('zero-fills day buckets', () => {
		const pts = getTimeSeries(db, D0, D0 + 3 * DAY, 0, 'day');
		expect(pts).toEqual([
			{ t: D0, visitors: 2, pageviews: 3 },
			{ t: D0 + DAY, visitors: 0, pageviews: 0 },
			{ t: D0 + 2 * DAY, visitors: 1, pageviews: 1 }
		]);
	});

	it('buckets days in the viewer time zone', () => {
		// UTC-8: local midnight on Oct 31 is 08:00 UTC. C (Oct 31 23:00 UTC), A×2 (Nov 1 01:00 UTC) and
		// B (Nov 1 05:00 UTC) are all on Oct 31 local time; by UTC, A and B would be on Nov 1.
		const from = D0 - 16 * HOUR;
		const pts = getTimeSeries(db, from, from + 2 * DAY, -8 * 60, 'day');
		expect(pts).toEqual([
			{ t: from, visitors: 3, pageviews: 4 },
			{ t: from + DAY, visitors: 0, pageviews: 0 }
		]);
	});

	it('zero-fills hours and months', () => {
		expect(getTimeSeries(db, D0, D0 + 6 * HOUR, 0, 'hour').map((p) => p.pageviews)).toEqual([0, 2, 0, 0, 0, 1]);
		const months = getTimeSeries(db, Date.UTC(2026, 9, 1), Date.UTC(2027, 0, 1), 0, 'month');
		expect(months.map((p) => [new Date(p.t).toISOString().slice(0, 7), p.pageviews])).toEqual([
			['2026-10', 1],
			['2026-11', 4],
			['2026-12', 0]
		]);
	});

	it('refuses more than 1000 buckets', () => {
		expect(() => getTimeSeries(db, 0, 1001 * HOUR, 0, 'hour')).toThrow(TooManyBucketsError);
	});
});

describe('breakdown', () => {
	it('groups by a dimension, most visitors first', () => {
		expect(getBreakdown(db, D0, D0 + 3 * DAY, 'page', 50)).toEqual([
			{ key: '/curation', visitors: 2, pageviews: 3 },
			{ key: '/picture', visitors: 1, pageviews: 1 }
		]);
	});

	it('counts referrers on entry pageviews, with (direct) for none', () => {
		expect(getBreakdown(db, D0, D0 + 3 * DAY, 'referrer', 50)).toEqual([
			{ key: '(direct)', visitors: 2, pageviews: 2 },
			{ key: 'google.com', visitors: 1, pageviews: 1 }
		]);
		expect(getBreakdown(db, D0, D0 + 3 * DAY, 'browser', 1)).toEqual([{ key: 'Unknown', visitors: 1, pageviews: 3 }]);
	});

	it('knows only its fixed dimensions', () => {
		expect(isDimension('page')).toBe(true);
		for (const d of ['Path', 'page; DROP TABLE Events', 'toString', null]) expect(isDimension(d), String(d)).toBe(false);
	});
});

it('counts realtime visitors over the last 5 minutes, any event type', () => {
	db.exec('DELETE FROM Events WHERE Ts > ' + (D0 + 2 * HOUR));
	expect(getRealtimeVisitors(db, D0 + HOUR + 4 * 60_000)).toBe(2); // A and Z
	expect(getRealtimeVisitors(db, D0 + HOUR + 6 * 60_000)).toBe(1); // A's second pageview only
});
