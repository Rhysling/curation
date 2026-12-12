import { fileResponse } from '#lib/server/pic-files.ts';
import { getThumb, isThumbWidth } from '#lib/server/thumbs.ts';
import type { RequestHandler } from './$types';

/** /thumbs/<width>/<original file name>.webp — generated on first request. */
export const GET: RequestHandler = async ({ params, request }) => {
	const width = Number(params.width);
	const fileName = params.file.endsWith('.webp') ? params.file.slice(0, -'.webp'.length) : '';
	if (!isThumbWidth(width) || !fileName) return new Response('Not found', { status: 404 });

	const thumb = await getThumb(fileName, width).catch((e: unknown) => {
		console.error(`Thumbnail failed for ${fileName} at ${width}px`, e);
		return null;
	});
	if (!thumb) return new Response('Not found', { status: 404 });

	return fileResponse(request, thumb, 'image/webp');
};

export const HEAD = GET;
