import { clientIp } from '#lib/server/traffic/client-ip.ts';
import { MAX_BODY_BYTES, processCollect } from '#lib/server/traffic/collector.ts';
import { FixedWindowLimiter } from '#lib/server/traffic/rate-limit.ts';
import type { RequestHandler } from './$types';

/*
	Anonymous traffic beacon (URL kept from the .NET back end; any letter case, see src/hooks.ts).
	The body is JSON sent as text/plain by sendBeacon. Always 204, whatever happens; never logs
	the body, IP or User-Agent.
*/

const limiter = new FixedWindowLimiter(60, 3000);
const noContent = () => new Response(null, { status: 204 });

/** The body as text, or null when it's empty or over MAX_BODY_BYTES (read no further than that). */
const readBody = async (request: Request): Promise<string | null> => {
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES || !request.body) return null;
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.length;
		if (size > MAX_BODY_BYTES) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	return size ? Buffer.concat(chunks).toString('utf8') : null;
};

export const POST: RequestHandler = async (event) => {
	try {
		const ip = clientIp(event);
		if (!limiter.take(ip)) return noContent();
		const body = await readBody(event.request);
		if (body) processCollect(body, ip, event.request.headers.get('user-agent') ?? '', Date.now());
	} catch {
		// Tracking must never affect the site.
	}
	return noContent();
};
