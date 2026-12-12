import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getTrafficDb, type TrafficDb } from './db.ts';
import { deviceType, isBot, parseUserAgent } from './user-agent.ts';

/*
	Turns a raw POST /api/Traffic/Collect body into stored rows (contract: docs/traffic-backend.md).
	Privacy: the IP and User-Agent are used only in memory (visitor hash, parsed families) and are
	never stored or logged. Callers swallow every exception: tracking must never affect the site.
*/

export const MAX_BODY_BYTES = 4096;
const MAX_FIELD = 256;
const MAX_PROPS = 2048;
const MAX_DURATION_MS = 1_800_000;
const SESSION_GAP_MS = 1_800_000;

export type CollectOptions = {
	siteKey: string;
	/** Referrers from these hosts (www. ignored) count as direct. */
	ownHosts: string[];
	/** `event` names accepted; empty in v1, so every event is dropped. */
	allowedEventNames: string[];
};

export const DEFAULT_OPTIONS: CollectOptions = {
	siteKey: 'polson.com',
	ownHosts: ['polson.com', 'polson.fly.dev', 'localhost'],
	allowedEventNames: []
};

type EventIn = {
	type?: unknown;
	pvId?: unknown;
	path?: unknown;
	page?: unknown;
	pic?: unknown;
	keyword?: unknown;
	ref?: unknown;
	utmSource?: unknown;
	utmMedium?: unknown;
	utmCampaign?: unknown;
	sw?: unknown;
	lang?: unknown;
	durationMs?: unknown;
	name?: unknown;
	props?: unknown;
};

// ---- Salt (rotates daily, UTC) ----

// Keyed by handle too: after a restore the reopened DB has other salts.
let salt: { db: TrafficDb; day: string; value: Buffer } | undefined;

const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

const getSalt = (db: TrafficDb, now: number): Buffer => {
	const day = utcDay(now);
	if (salt?.db === db && salt.day === day) return salt.value;
	db.prepare('INSERT OR IGNORE INTO Salts (Day, Salt) VALUES (?, ?)').run(day, randomBytes(32));
	const row = db.prepare('SELECT Salt FROM Salts WHERE Day = ?').get(day) as { Salt: Buffer };
	salt = { db, day, value: row.Salt };
	return salt.value;
};

const visitorHash = (db: TrafficDb, opts: CollectOptions, ip: string, ua: string, now: number) =>
	createHash('sha256')
		.update(getSalt(db, now))
		.update(opts.siteKey, 'utf8')
		.update(ip, 'utf8')
		.update(ua, 'utf8')
		.digest('hex')
		.toUpperCase() // .NET Convert.ToHexString, so hashes from the old back end match on the same day
		.slice(0, 32);

// ---- Field derivations ----

/** Optional text: missing or blank → null, otherwise at most 256 characters. */
const trunc = (v: unknown): string | null => {
	if (typeof v !== 'string' || !v.trim()) return null;
	return v.length > MAX_FIELD ? v.slice(0, MAX_FIELD) : v;
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const normalizeHost = (host: string) => {
	const h = host.trim().toLowerCase();
	return h.startsWith('www.') ? h.slice(4) : h;
};

/** Host only (never path or query); null for direct, unparsable or own-site referrers. */
export const referrerHost = (ref: unknown, ownHosts: string[]): string | null => {
	if (typeof ref !== 'string' || !ref.trim()) return null;
	const url = URL.parse(ref.trim());
	if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) return null;
	const host = normalizeHost(url.hostname);
	return ownHosts.some((h) => normalizeHost(h) === host) ? null : trunc(host);
};

export const screenBucket = (sw: unknown): string | null => {
	const w = num(sw);
	if (w === null || w <= 0) return null;
	if (w < 640) return '<640';
	if (w < 1024) return '640-1024';
	if (w < 1440) return '1024-1440';
	return '>1440';
};

const lang = (v: unknown): string | null => {
	if (typeof v !== 'string') return null;
	const l = v.trim();
	return l ? l.slice(0, 16) : null;
};

// ---- Rows ----

type Row = {
	Ts: number;
	EventType: 'pageview' | 'event';
	EventName: string | null;
	PageviewId: string;
	VisitorHash: string;
	SessionId: string;
	Path: string;
	Page: string | null;
	PicSlug: string | null;
	Keyword: string | null;
	IsEntry: number;
	ReferrerHost: string | null;
	UtmSource: string | null;
	UtmMedium: string | null;
	UtmCampaign: string | null;
	Browser: string | null;
	Os: string | null;
	DeviceType: string;
	ScreenBucket: string | null;
	Lang: string | null;
	Props: string | null;
};

const COLUMNS = [
	'Ts', 'EventType', 'EventName', 'PageviewId', 'VisitorHash', 'SessionId', 'Path', 'Page', 'PicSlug', 'Keyword',
	'IsEntry', 'ReferrerHost', 'UtmSource', 'UtmMedium', 'UtmCampaign', 'Browser', 'Os', 'DeviceType', 'ScreenBucket',
	'Lang', 'Props'
] as const satisfies readonly (keyof Row)[];

const INSERT = `INSERT INTO Events (SchemaVersion, ${COLUMNS.join(', ')}) VALUES (1, ${COLUMNS.map((c) => '@' + c).join(', ')})`;

const insert = (db: TrafficDb, row: Row) => db.prepare(INSERT).run(row);

const findRecentSession = (db: TrafficDb, hash: string, now: number): string | undefined =>
	(
		db
			.prepare('SELECT SessionId FROM Events WHERE VisitorHash = ? AND Ts >= ? ORDER BY Ts DESC LIMIT 1')
			.get(hash, now - SESSION_GAP_MS) as { SessionId: string } | undefined
	)?.SessionId;

const newSessionId = () => randomUUID().replaceAll('-', '');

const baseRow = (ua: string, now: number, hash: string) => {
	const { browser, os } = parseUserAgent(ua);
	return { Ts: now, VisitorHash: hash, Browser: trunc(browser), Os: trunc(os), DeviceType: deviceType(ua) };
};

const pageview = (db: TrafficDb, opts: CollectOptions, ev: EventIn, pvId: string, hash: string, ua: string, now: number) => {
	const path = ev.path;
	if (typeof path !== 'string' || !path.startsWith('/') || path.length > MAX_FIELD) return 'drop:path';

	const sessionId = findRecentSession(db, hash, now);
	insert(db, {
		...baseRow(ua, now, hash),
		EventType: 'pageview',
		EventName: null,
		PageviewId: pvId,
		SessionId: sessionId ?? newSessionId(),
		IsEntry: sessionId ? 0 : 1,
		Path: path,
		Page: trunc(ev.page),
		PicSlug: trunc(ev.pic),
		Keyword: trunc(ev.keyword)?.toLowerCase() ?? null,
		ReferrerHost: referrerHost(ev.ref, opts.ownHosts),
		UtmSource: trunc(ev.utmSource),
		UtmMedium: trunc(ev.utmMedium),
		UtmCampaign: trunc(ev.utmCampaign),
		ScreenBucket: screenBucket(ev.sw),
		Lang: lang(ev.lang),
		Props: null
	});
	return 'pageview';
};

const leave = (db: TrafficDb, ev: EventIn, pvId: string, hash: string) => {
	const d = num(ev.durationMs);
	if (d === null) return 'drop:duration';
	const ms = Math.round(Math.min(MAX_DURATION_MS, Math.max(0, d)));
	const res = db
		.prepare(
			`UPDATE Events SET DurationMs = MAX(COALESCE(DurationMs, 0), ?)
			 WHERE PageviewId = ? AND VisitorHash = ? AND EventType = 'pageview'`
		)
		.run(ms, pvId, hash);
	return res.changes > 0 ? 'leave' : 'leave:nomatch';
};

const event = (db: TrafficDb, opts: CollectOptions, ev: EventIn, pvId: string, hash: string, ua: string, now: number) => {
	const name = trunc(ev.name);
	if (!name || !opts.allowedEventNames.includes(name)) return 'drop:event';

	let props: string | null = null;
	if (ev.props !== undefined && ev.props !== null) {
		const raw = JSON.stringify(ev.props);
		props = Buffer.byteLength(raw) <= MAX_PROPS ? raw : null;
	}

	const ctx = db
		.prepare(
			`SELECT SessionId, Path, Page FROM Events
			 WHERE PageviewId = ? AND VisitorHash = ? AND EventType = 'pageview' ORDER BY Ts DESC LIMIT 1`
		)
		.get(pvId, hash) as { SessionId: string; Path: string; Page: string | null } | undefined;

	insert(db, {
		...baseRow(ua, now, hash),
		EventType: 'event',
		EventName: name,
		PageviewId: pvId,
		SessionId: ctx?.SessionId ?? findRecentSession(db, hash, now) ?? newSessionId(),
		IsEntry: 0,
		Path: ctx?.Path ?? '/',
		Page: ctx?.Page ?? null,
		PicSlug: null,
		Keyword: null,
		ReferrerHost: null,
		UtmSource: null,
		UtmMedium: null,
		UtmCampaign: null,
		ScreenBucket: null,
		Lang: null,
		Props: props
	});
	return 'event';
};

/** Processes one beacon body. Returns what happened (for tests and debug only; the response is always 204). */
export const processCollect = (
	body: string,
	ip: string,
	userAgent: string,
	now: number,
	opts: CollectOptions = DEFAULT_OPTIONS,
	db: TrafficDb = getTrafficDb()
): string => {
	if (isBot(userAgent)) return 'drop:ua';

	let ev: EventIn;
	try {
		const parsed: unknown = JSON.parse(body);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 'drop:json';
		// camelCase, matched case-insensitively like the old back end's System.Text.Json.
		const f = new Map(Object.entries(parsed).map(([k, v]) => [k.toLowerCase(), v as unknown]));
		ev = {
			type: f.get('type'),
			pvId: f.get('pvid'),
			path: f.get('path'),
			page: f.get('page'),
			pic: f.get('pic'),
			keyword: f.get('keyword'),
			ref: f.get('ref'),
			utmSource: f.get('utmsource'),
			utmMedium: f.get('utmmedium'),
			utmCampaign: f.get('utmcampaign'),
			sw: f.get('sw'),
			lang: f.get('lang'),
			durationMs: f.get('durationms'),
			name: f.get('name'),
			props: f.get('props')
		};
	} catch {
		return 'drop:json';
	}

	const type = ev.type;
	if (type !== 'pageview' && type !== 'leave' && type !== 'event') return 'drop:type';
	const pvId = trunc(ev.pvId);
	if (!pvId) return 'drop:pvId';

	const hash = visitorHash(db, opts, ip, userAgent, now);
	if (type === 'pageview') return pageview(db, opts, ev, pvId, hash, userAgent, now);
	if (type === 'leave') return leave(db, ev, pvId, hash);
	return event(db, opts, ev, pvId, hash, userAgent, now);
};
