import { COLLECT_PATH } from './legacy-paths.ts';

/*
	Cookieless traffic beacons (browser only), ported from the old SPA's tracker.
	Contract: docs/traffic-backend.md; server side: #lib/server/traffic/collector.ts.

	- One pageview per navigation (root layout's afterNavigate); a "leave" with the visible time
	  when the page is hidden, closed or navigated away from. Leaves may repeat: the server keeps the max.
	- The referrer and utm_* tags are sent with the first pageview of a page load only.
	- Sends nothing for admins or automated browsers (navigator.webdriver).
	- Never throws: tracking failures are swallowed.
*/

const SCHEMA_VERSION = 1;

type Payload = {
	type: 'pageview' | 'leave' | 'event';
	v: number;
	pvId: string;
	path?: string;
	page?: string;
	pic?: string;
	keyword?: string;
	ref?: string;
	utmSource?: string;
	utmMedium?: string;
	utmCampaign?: string;
	sw?: number;
	lang?: string;
	durationMs?: number;
};

let currentPvId: string | null = null;
let visibleMs = 0;
let visibleSince: number | null = null;
let isFirstPageview = true;
let listenersAttached = false;
let isDisabled = (): boolean => true;

const send = (payload: Payload) => {
	if (isDisabled()) return;
	try {
		// A string body goes as text/plain; sendBeacon survives the page closing.
		const body = JSON.stringify(payload);
		if (!navigator.sendBeacon?.(COLLECT_PATH, body))
			fetch(COLLECT_PATH, { method: 'POST', body, keepalive: true }).catch(() => {});
	} catch {
		/* tracking must never break the site */
	}
};

const isVisible = () => document.visibilityState === 'visible';
const getVisibleMs = (now = Date.now()) => visibleMs + (visibleSince !== null ? now - visibleSince : 0);

const sendLeave = () => {
	if (currentPvId) send({ type: 'leave', v: SCHEMA_VERSION, pvId: currentPvId, durationMs: getVisibleMs() });
};

const onVisibilityChange = () => {
	if (isVisible()) {
		visibleSince ??= Date.now();
	} else {
		// Bank the visible time, then report it.
		visibleMs = getVisibleMs();
		visibleSince = null;
		sendLeave();
	}
};

/** Call once in the browser. `disabled` is checked before every send (e.g. "signed in as admin"). */
export const initTracker = (disabled: () => boolean) => {
	isDisabled = () => {
		try {
			return disabled() || !!navigator.webdriver;
		} catch {
			return true;
		}
	};
	if (listenersAttached) return;
	listenersAttached = true;
	document.addEventListener('visibilitychange', onVisibilityChange);
	window.addEventListener('pagehide', sendLeave);
};

const nonEmpty = (s: string | null | undefined) => s || undefined;

export const trackPageview = (url: URL, page: string | undefined) => {
	try {
		sendLeave(); // close out the previous pageview

		currentPvId = crypto.randomUUID();
		visibleMs = 0;
		visibleSince = isVisible() ? Date.now() : null;

		const q = url.searchParams;
		const payload: Payload = {
			type: 'pageview',
			v: SCHEMA_VERSION,
			pvId: currentPvId,
			path: url.pathname,
			page,
			pic: nonEmpty(q.get('p')),
			keyword: nonEmpty(q.get('kw')?.trim().toLowerCase()),
			sw: window.innerWidth,
			lang: navigator.language
		};
		if (isFirstPageview) {
			isFirstPageview = false;
			payload.ref = nonEmpty(document.referrer);
			payload.utmSource = nonEmpty(q.get('utm_source'));
			payload.utmMedium = nonEmpty(q.get('utm_medium'));
			payload.utmCampaign = nonEmpty(q.get('utm_campaign'));
		}
		send(payload);
	} catch {
		/* ignore */
	}
};
