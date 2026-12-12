import { fileResponse, picPath } from '#lib/server/pic-files.ts';
import type { RequestHandler } from './$types';

/** Original pictures (RSS enclosures, zoom, external links). Any file in the pics folder is served. */
export const GET: RequestHandler = async ({ params, request }) => {
	const file = picPath(params.file);
	if (!file) return new Response('Not found', { status: 404 });
	return fileResponse(request, file);
};

export const HEAD = GET;
