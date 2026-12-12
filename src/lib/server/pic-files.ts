import { createReadStream } from 'node:fs';
import { access, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { IMAGE_EXTENSIONS } from '#lib/pictures.ts';
import { picsDir } from './config.ts';

const CONTENT_TYPES: Record<string, string> = {
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.png': 'image/png',
	'.gif': 'image/gif',
	'.webp': 'image/webp'
};

/** A bare image file name: no path parts, not hidden, allowed extension. */
export const isValidPicFileName = (fileName: string): boolean =>
	!!fileName &&
	!fileName.startsWith('.') &&
	!/[/\\\0]/.test(fileName) &&
	(IMAGE_EXTENSIONS as readonly string[]).includes(path.extname(fileName).toLowerCase());

/** Absolute path of a picture in the pics folder, or null if the name is not acceptable. */
export const picPath = (fileName: string): string | null => {
	if (!isValidPicFileName(fileName)) return null;
	const dir = path.resolve(picsDir());
	const full = path.resolve(dir, fileName);
	return path.dirname(full) === dir ? full : null;
};

export const contentTypeFor = (file: string): string =>
	CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';

const notFound = () => new Response('Not found', { status: 404 });

/**
 * Streams a file with validators so browsers and Cloudflare can revalidate cheaply.
 * Files can be replaced under the same name (re-upload), so caching is time-limited, not immutable.
 */
export const fileResponse = async (
	request: Request,
	file: string,
	contentType = contentTypeFor(file)
): Promise<Response> => {
	const info = await stat(file).catch(() => null);
	if (!info?.isFile()) return notFound();

	const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
	const headers = new Headers({
		'content-type': contentType,
		'cache-control': 'public, max-age=3600, stale-while-revalidate=86400',
		etag,
		'last-modified': info.mtime.toUTCString(),
		'x-content-type-options': 'nosniff'
	});

	if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });

	headers.set('content-length', String(info.size));
	if (request.method === 'HEAD') return new Response(null, { headers });

	const body = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
	return new Response(body, { headers });
};

// ---- Admin file operations (callers validate names first; picPath() refuses bad ones) ----

const requirePath = (fileName: string): string => {
	const p = picPath(fileName);
	if (!p) throw new Error(`Invalid picture file name: ${fileName}`);
	return p;
};

export const picFileExists = async (fileName: string): Promise<boolean> => {
	const p = picPath(fileName);
	return !!p && (await access(p).then(() => true, () => false));
};

/** Image file names in the pics folder (top level only), sorted. */
export const listPicFiles = async (): Promise<string[]> => {
	const entries = await readdir(picsDir(), { withFileTypes: true }).catch(() => []);
	return entries
		.filter((e) => e.isFile() && isValidPicFileName(e.name))
		.map((e) => e.name)
		.sort();
};

/** Writes via a temp file and rename, so a half-written upload is never served. Overwrites. */
export const writePicFile = async (fileName: string, bytes: Uint8Array): Promise<void> => {
	const dest = requirePath(fileName);
	await mkdir(picsDir(), { recursive: true });
	const tmp = path.join(picsDir(), `.upload-${process.pid}-${Date.now()}.tmp`);
	try {
		await writeFile(tmp, bytes);
		await rename(tmp, dest);
	} catch (e) {
		await rm(tmp, { force: true });
		throw e;
	}
};

export const renamePicFile = async (from: string, to: string): Promise<void> => {
	await rename(requirePath(from), requirePath(to));
};

export const deletePicFile = async (fileName: string): Promise<void> => {
	await rm(requirePath(fileName), { force: true });
};
