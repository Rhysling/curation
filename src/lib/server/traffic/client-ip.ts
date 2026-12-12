import type { RequestEvent } from '@sveltejs/kit';

/*
	The visitor's IP, for the visitor hash and rate limit only (never stored or logged).
	polson.com goes through Cloudflare's proxy, then Fly's: Cloudflare puts the visitor in
	CF-Connecting-IP and Fly in Fly-Client-IP (Cloudflare's address when proxied). A direct caller
	can set these headers, which only skews its own analytics; the collect limiter also has a global cap.
*/
export const clientIp = (event: Pick<RequestEvent, 'request' | 'getClientAddress'>): string => {
	const h = event.request.headers;
	const ip = h.get('cf-connecting-ip') ?? h.get('fly-client-ip');
	if (ip) return ip.trim();
	try {
		return event.getClientAddress().replace(/^::ffff:/, '');
	} catch {
		return '';
	}
};
