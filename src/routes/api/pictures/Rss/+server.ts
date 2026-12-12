import { getDb } from '#lib/server/db/index.ts';
import { getRssPictures } from '#lib/server/pictures.ts';
import { buildRss } from '#lib/server/rss.ts';
import type { RequestHandler } from './$types';

/** RSS feed at its original URL (any letter case is accepted; see src/hooks.ts). */
export const GET: RequestHandler = ({ url }) =>
	new Response(buildRss(url.origin, getRssPictures(getDb())), {
		headers: {
			'content-type': 'application/rss+xml; charset=utf-8',
			'cache-control': 'public, max-age=600'
		}
	});
