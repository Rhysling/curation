import { and, desc, eq } from 'drizzle-orm';
import { getSlug, type PublicPicture } from '#lib/pictures.ts';
import type { CurationDb } from './db/index.ts';
import { pictures, type PictureRow } from './db/schema.ts';

export const toPublicPicture = (p: PictureRow): PublicPicture => ({
	id: p.id,
	fileName: p.fileName,
	seq: p.seq,
	ts: p.ts,
	title: p.title,
	description: p.description,
	keywords: p.keywords ?? [],
	link: p.link
});

/** Pictures shown publicly: not deleted, file not missing. In curation order. */
export const getPublicPictures = (db: CurationDb): PublicPicture[] =>
	db
		.select()
		.from(pictures)
		.where(and(eq(pictures.isDeleted, false), eq(pictures.isMissing, false)))
		.orderBy(pictures.seq)
		.all()
		.map(toPublicPicture);

/** Exact slug match among public pictures (never a prefix match). */
export const findPublicPictureBySlug = (db: CurationDb, slug: string): PublicPicture | undefined =>
	slug ? getPublicPictures(db).find((p) => getSlug(p.fileName) === slug) : undefined;

/** RSS: the 50 newest non-deleted pictures flagged IsRss (same query as the .NET back end). */
export const getRssPictures = (db: CurationDb): PublicPicture[] =>
	db
		.select()
		.from(pictures)
		.where(and(eq(pictures.isDeleted, false), eq(pictures.isRss, true)))
		.orderBy(desc(pictures.ts))
		.limit(50)
		.all()
		.map(toPublicPicture);
