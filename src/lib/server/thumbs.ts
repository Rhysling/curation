import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { THUMB_WIDTHS, type ThumbWidth } from '#lib/pictures.ts';
import { dataDir } from './config.ts';
import { picPath } from './pic-files.ts';

/*
	WebP thumbnails, made on first request and cached on disk at DATA_DIR/thumbs/<width>/<file>.webp.
	A thumbnail older than its original (re-upload under the same name) is remade.
	Thumbnails are derived data: safe to delete, not backed up.
*/

export const isThumbWidth = (w: number): w is ThumbWidth => (THUMB_WIDTHS as readonly number[]).includes(w);

export const thumbsDir = (): string => path.join(dataDir(), 'thumbs');

const thumbPath = (fileName: string, width: ThumbWidth) =>
	path.join(thumbsDir(), String(width), `${fileName}.webp`);

const inFlight = new Map<string, Promise<string | null>>();

const makeThumb = async (src: string, dest: string, width: ThumbWidth): Promise<void> => {
	await mkdir(path.dirname(dest), { recursive: true });
	const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
	try {
		// animated: keeps GIF animation; rotate(): applies EXIF orientation before resizing.
		await sharp(src, { animated: true })
			.rotate()
			.resize({ width, withoutEnlargement: true })
			.webp({ quality: 80 })
			.toFile(tmp);
		await rename(tmp, dest);
	} catch (e) {
		await rm(tmp, { force: true });
		throw e;
	}
};

/** Path of an up-to-date thumbnail, creating it if needed. Null if the original doesn't exist. */
export const getThumb = async (fileName: string, width: ThumbWidth): Promise<string | null> => {
	const src = picPath(fileName);
	if (!src) return null;

	const key = `${width}/${fileName}`;
	const pending = inFlight.get(key);
	if (pending) return pending;

	const job = (async () => {
		const srcInfo = await stat(src).catch(() => null);
		if (!srcInfo?.isFile()) return null;

		const dest = thumbPath(fileName, width);
		const destInfo = await stat(dest).catch(() => null);
		if (!destInfo || destInfo.mtimeMs < srcInfo.mtimeMs) await makeThumb(src, dest, width);
		return dest;
	})().finally(() => inFlight.delete(key));

	inFlight.set(key, job);
	return job;
};

/** Removes a picture's thumbnails (after its file is renamed, replaced or deleted). */
export const deleteThumbs = async (fileName: string): Promise<void> => {
	await Promise.all(THUMB_WIDTHS.map((w) => rm(thumbPath(fileName, w), { force: true })));
};
