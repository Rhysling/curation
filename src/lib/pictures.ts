/*
	Picture helpers shared by server and browser: slugs, image URLs, ordering, keyword filtering.
*/

/** A picture as the public pages see it (no admin flags). */
export type PublicPicture = {
	id: number;
	fileName: string;
	seq: number;
	ts: number;
	title: string | null;
	description: string | null;
	keywords: string[];
	link: string | null;
};

export const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif'] as const;

/**
 * A picture's slug is its file name minus the extension; the `p` query param uses it.
 * Always match slugs exactly — a prefix match makes "cuisine" resolve to "cuisine-popularity.png".
 */
export const getSlug = (fileName: string): string => {
	const ixp = fileName.lastIndexOf('.');
	return ixp > 0 ? fileName.substring(0, ixp) : '';
};

// ---- Image URLs ----

/** Thumbnail widths generated on demand (WebP). The original is used for zoom. */
export const THUMB_WIDTHS = [480, 1200] as const;
export type ThumbWidth = (typeof THUMB_WIDTHS)[number];

/**
 * `version` (the picture's ts) changes when an image is replaced under the same name, so browsers
 * and Cloudflare fetch the new one instead of a cached copy. The server ignores the query.
 */
const v = (version?: number) => (version ? `?v=${version}` : '');

export const picUrl = (fileName: string, version?: number): string =>
	`/pics/${encodeURIComponent(fileName)}${v(version)}`;

export const thumbUrl = (fileName: string, width: ThumbWidth, version?: number): string =>
	`/thumbs/${width}/${encodeURIComponent(fileName)}.webp${v(version)}`;

export const thumbSrcset = (fileName: string, version?: number): string =>
	THUMB_WIDTHS.map((w) => `${thumbUrl(fileName, w, version)} ${w}w`).join(', ');

// ---- Ordering (returns new arrays) ----

export const orderBySeq = <T extends { seq: number }>(list: T[]): T[] =>
	[...list].sort((a, b) => a.seq - b.seq);

export const orderByTs = <T extends { ts: number }>(list: T[]): T[] =>
	[...list].sort((a, b) => b.ts - a.ts);
