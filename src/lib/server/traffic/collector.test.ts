import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { processCollect, referrerHost, screenBucket } from './collector.ts';
import { openTrafficDb, type TrafficDb } from './db.ts';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const IP = '203.0.113.7';
const T0 = Date.UTC(2026, 11, 11, 12, 0, 0);
const MIN = 60_000;

let db: TrafficDb;
beforeEach(() => {
	db = openTrafficDb(':memory:');
});

const send = (body: unknown, opts: { ip?: string; ua?: string; now?: number } = {}) =>
	processCollect(typeof body === 'string' ? body : JSON.stringify(body), opts.ip ?? IP, opts.ua ?? UA, opts.now ?? T0, undefined, db);
const pv = (pvId: string, extra: Record<string, unknown> = {}) => ({ type: 'pageview', v: 1, pvId, path: '/curation', page: 'Curation', ...extra });
type EventRow = Record<string, unknown> & { SessionId: string; IsEntry: number; DurationMs: number | null };
const rows = () => db.prepare('SELECT * FROM Events ORDER BY Id').all() as EventRow[];

describe('collect: validity', () => {
	it('stores a valid pageview with derived fields', () => {
		expect(send(pv('a', { sw: 1280, lang: ' en-US ', ref: 'https://www.Google.com/search?q=x', pic: 'zebra', keyword: 'Food', utmSource: 'news' }))).toBe('pageview');
		expect(rows()[0]).toMatchObject({
			EventType: 'pageview', PageviewId: 'a', Path: '/curation', Page: 'Curation', PicSlug: 'zebra', Keyword: 'food',
			ReferrerHost: 'google.com', UtmSource: 'news', ScreenBucket: '1024-1440', Lang: 'en-US', Browser: 'Chrome',
			Os: 'Windows', DeviceType: 'desktop', IsEntry: 1, Ts: T0, SchemaVersion: 1
		});
	});

	it('drops bots, bad JSON, unknown types, missing pvId and bad paths', () => {
		expect(send(pv('a'), { ua: 'Googlebot/2.1' })).toBe('drop:ua');
		expect(send(pv('a'), { ua: '' })).toBe('drop:ua');
		expect(send('{not json')).toBe('drop:json');
		expect(send('[1]')).toBe('drop:json');
		expect(send({ ...pv('a'), type: 'click' })).toBe('drop:type');
		expect(send({ ...pv(''), pvId: '' })).toBe('drop:pvId');
		expect(send(pv('a', { path: 'curation' }))).toBe('drop:path');
		expect(send(pv('a', { path: '/' + 'x'.repeat(256) }))).toBe('drop:path');
		expect(rows()).toHaveLength(0);
	});

	it('matches field names case-insensitively and truncates long text', () => {
		send({ Type: 'pageview', PVID: 'a', Path: '/x', page: 'p'.repeat(300) });
		expect((rows()[0].Page as string).length).toBe(256);
	});

	it('drops events while the whitelist is empty', () => {
		send(pv('a'));
		expect(send({ type: 'event', v: 1, pvId: 'a', name: 'pic_view', props: { slug: 'x' } })).toBe('drop:event');
	});

	it('stores whitelisted events in the pageview context', () => {
		send(pv('a'));
		const opts = { siteKey: 'polson.com', ownHosts: [], allowedEventNames: ['pic_view'] };
		expect(processCollect(JSON.stringify({ type: 'event', pvId: 'a', name: 'pic_view', props: { slug: 'x' } }), IP, UA, T0 + 1, opts, db)).toBe('event');
		const [p, e] = rows();
		expect(e).toMatchObject({ EventType: 'event', EventName: 'pic_view', SessionId: p.SessionId, Path: '/curation', Props: '{"slug":"x"}' });
	});
});

describe('collect: privacy', () => {
	it('never stores the IP or the User-Agent', () => {
		send(pv('a', { ref: 'https://example.com/private/path?q=secret' }));
		const all = JSON.stringify(rows());
		expect(all).not.toContain(IP);
		expect(all).not.toContain(UA);
		expect(all).not.toContain('secret');
		expect(rows()[0].ReferrerHost).toBe('example.com');
	});

	it('hashes like the .NET back end: SHA-256(salt + site + ip + ua), upper hex, 32 chars', () => {
		send(pv('a'));
		const { Salt } = db.prepare('SELECT Salt FROM Salts').get() as { Salt: Buffer };
		const expected = createHash('sha256').update(Buffer.concat([Salt, Buffer.from('polson.com' + IP + UA)])).digest('hex').toUpperCase().slice(0, 32);
		expect(rows()[0].VisitorHash).toBe(expected);
	});

	it('uses a new salt each UTC day', () => {
		send(pv('a'));
		send(pv('b'), { now: T0 + 24 * 60 * MIN });
		const [a, b] = rows();
		expect(a.VisitorHash).not.toBe(b.VisitorHash);
		expect((db.prepare('SELECT count(*) AS n FROM Salts').get() as { n: number }).n).toBe(2);
	});
});

describe('collect: sessions and leave', () => {
	it('continues a session within 30 minutes, starts a new one after', () => {
		send(pv('a'));
		send(pv('b'), { now: T0 + 29 * MIN });
		send(pv('c'), { now: T0 + 60 * MIN });
		const [a, b, c] = rows();
		expect(b.SessionId).toBe(a.SessionId);
		expect([a.IsEntry, b.IsEntry, c.IsEntry]).toEqual([1, 0, 1]);
		expect(c.SessionId).not.toBe(a.SessionId);
	});

	it('another visitor gets another session', () => {
		send(pv('a'));
		send(pv('b'), { ip: '198.51.100.1' });
		const [a, b] = rows();
		expect(b.SessionId).not.toBe(a.SessionId);
	});

	it('keeps the longest duration, clamped, and ignores unknown pageviews', () => {
		send(pv('a'));
		const leave = (pvId: string, durationMs: unknown) => send({ type: 'leave', v: 1, pvId, durationMs });
		expect(leave('a', 5000)).toBe('leave');
		leave('a', 3000);
		expect(rows()[0].DurationMs).toBe(5000);
		leave('a', 99_999_999);
		expect(rows()[0].DurationMs).toBe(1_800_000);
		expect(leave('zzz', 1000)).toBe('leave:nomatch');
		expect(leave('a', 'long')).toBe('drop:duration');
	});

	it("a leave from another visitor can't change a pageview", () => {
		send(pv('a'));
		send({ type: 'leave', pvId: 'a', durationMs: 5000 }, { ip: '198.51.100.1' });
		expect(rows()[0].DurationMs).toBeNull();
	});
});

describe('collect helpers', () => {
	it('keeps only foreign referrer hosts, without www.', () => {
		const own = ['polson.com', 'localhost'];
		expect(referrerHost('https://www.polson.com/x', own)).toBeNull();
		expect(referrerHost('http://localhost:5050/', own)).toBeNull();
		expect(referrerHost('https://WWW.Bing.com/?q=1', own)).toBe('bing.com');
		expect(referrerHost('android-app://com.google', own)).toBeNull();
		expect(referrerHost('not a url', own)).toBeNull();
	});

	it('buckets screen widths', () => {
		expect([0, 320, 640, 1023, 1024, 1440, 'x'].map(screenBucket)).toEqual([null, '<640', '640-1024', '640-1024', '1024-1440', '>1440', null]);
	});
});
