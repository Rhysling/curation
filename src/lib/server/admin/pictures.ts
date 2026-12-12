import { eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import type { AdminPicture, AuditList } from '#lib/admin/types.ts';
import {
	cleanKeywords,
	emptyToNull,
	isSlugTaken,
	normalizeLink,
	validateFileName,
	validateLink
} from '#lib/admin/validation.ts';
import { getSlug } from '#lib/pictures.ts';
import type { CurationDb } from '../db/index.ts';
import { pictures, type PictureRow } from '../db/schema.ts';
import { deletePicFile, listPicFiles, picFileExists, renamePicFile, writePicFile } from '../pic-files.ts';
import { deleteThumbs } from '../thumbs.ts';
import { bool, InputError, int, str, strList } from './http.ts';

/*
	Picture administration, ported from the .NET PicturesController / PicturesSqliteDb,
	with server-side checks the old back end left to the browser (slug clashes, rename targets,
	real image content) and clean-up of files an upload or rename leaves behind.
*/

export const toAdminPicture = (p: PictureRow): AdminPicture => ({
	id: p.id,
	fileName: p.fileName,
	seq: p.seq,
	ts: p.ts,
	title: p.title,
	description: p.description,
	keywords: p.keywords ?? [],
	link: p.link,
	isMissing: p.isMissing,
	isDeleted: p.isDeleted,
	isRss: p.isRss ?? false
});

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** All pictures, deleted and missing included, in curation order. */
export const getAllPictures = (db: CurationDb): AdminPicture[] =>
	db.select().from(pictures).orderBy(pictures.seq, pictures.id).all().map(toAdminPicture);

export const getPicture = (db: CurationDb, id: number): AdminPicture | undefined => {
	const row = db.select().from(pictures).where(eq(pictures.id, id)).get();
	return row && toAdminPicture(row);
};

/** Reads and cleans a picture sent by the admin UI. */
export const parsePictureInput = (b: Record<string, unknown>): AdminPicture => {
	const link = normalizeLink(str(b.link, 'Link'));
	const linkError = validateLink(link);
	if (linkError) throw new InputError(linkError);
	return {
		id: b.id === undefined ? 0 : int(b.id, 'Id'),
		fileName: str(b.fileName, 'File name').trim(),
		seq: int(b.seq, 'Seq'),
		ts: b.ts === undefined || b.ts === '' ? 0 : int(b.ts, 'Timestamp'),
		title: emptyToNull(str(b.title, 'Title')),
		description: emptyToNull(str(b.description, 'Description')),
		keywords: cleanKeywords(strList(b.keywords, 'Keywords')),
		link,
		isMissing: bool(b.isMissing),
		isDeleted: bool(b.isDeleted),
		isRss: bool(b.isRss)
	};
};

const columns = (p: AdminPicture) => ({
	fileName: p.fileName,
	seq: p.seq,
	ts: p.ts,
	title: p.title,
	description: p.description,
	keywords: p.keywords,
	link: p.link,
	isMissing: p.isMissing,
	isDeleted: p.isDeleted,
	isRss: p.isRss
});

const upsert = (db: CurationDb, p: AdminPicture): AdminPicture => {
	const row = p.id
		? db.update(pictures).set(columns(p)).where(eq(pictures.id, p.id)).returning().get()
		: db.insert(pictures).values(columns(p)).returning().get();
	if (!row) throw new InputError('Picture not found.');
	return toAdminPicture(row);
};

const assertUsableName = (db: CurationDb, fileName: string, id: number) => {
	const error = validateFileName(fileName);
	if (error) throw new InputError(error);
	if (isSlugTaken(getAllPictures(db), fileName, id))
		throw new InputError(`Another picture is already named "${getSlug(fileName)}".`);
};

/** How many pictures use a file (case-insensitive, like the old back end). */
const countUsing = (db: CurationDb, fileName: string): number =>
	db
		.select({ n: sql<number>`count(*)` })
		.from(pictures)
		.where(sql`lower(${pictures.fileName}) = lower(${fileName})`)
		.get()?.n ?? 0;

/** Deletes a file and its thumbnails unless another picture still uses it. */
const releaseFile = async (db: CurationDb, fileName: string) => {
	if (!fileName || countUsing(db, fileName) > 0) return;
	await deletePicFile(fileName);
	await deleteThumbs(fileName);
};

/** Saves fields; a changed file name renames the file. */
export const savePicture = async (db: CurationDb, p: AdminPicture): Promise<AdminPicture> => {
	if (!p.id) {
		if (p.fileName) assertUsableName(db, p.fileName, 0);
		return upsert(db, p);
	}

	const old = getPicture(db, p.id);
	if (!old) throw new InputError('Picture not found.');
	if (old.fileName === p.fileName) return upsert(db, p);

	assertUsableName(db, p.fileName, p.id);
	if (!old.fileName) throw new InputError('This picture has no image yet; upload one instead.');
	if (!(await picFileExists(old.fileName))) throw new InputError(`The file "${old.fileName}" is missing, so it can't be renamed.`);
	if (old.fileName.toLowerCase() !== p.fileName.toLowerCase() && (await picFileExists(p.fileName)))
		throw new InputError(`A file named "${p.fileName}" already exists.`);

	await renamePicFile(old.fileName, p.fileName);
	await deleteThumbs(old.fileName);
	try {
		return upsert(db, p);
	} catch (e) {
		await renamePicFile(p.fileName, old.fileName); // keep file and row in step
		throw e;
	}
};

const FORMAT_EXTENSIONS: Record<string, string[]> = {
	jpeg: ['.jpg', '.jpeg'],
	png: ['.png'],
	gif: ['.gif']
};

/** The bytes must be a JPEG, PNG or GIF that matches the file name's extension. */
const assertImage = async (fileName: string, bytes: Uint8Array) => {
	const format = await sharp(bytes)
		.metadata()
		.then((m) => m.format as string | undefined)
		.catch(() => undefined);
	const exts = format ? FORMAT_EXTENSIONS[format] : undefined;
	if (!exts) throw new InputError('The file is not a JPEG, PNG or GIF image.');
	if (!exts.some((ext) => fileName.toLowerCase().endsWith(ext)))
		throw new InputError(`The file is a ${format!.toUpperCase()} image; give it a matching extension.`);
};

/** Saves an uploaded image and the picture's fields. Ts becomes "now", as in the old back end. */
export const uploadPicture = async (
	db: CurationDb,
	p: AdminPicture,
	bytes: Uint8Array
): Promise<AdminPicture> => {
	if (!bytes.length) throw new InputError('The uploaded file is empty.');
	assertUsableName(db, p.fileName, p.id);
	await assertImage(p.fileName, bytes);

	const old = p.id ? getPicture(db, p.id) : undefined;
	if (p.id && !old) throw new InputError('Picture not found.');

	await writePicFile(p.fileName, bytes);
	await deleteThumbs(p.fileName);
	const saved = upsert(db, { ...p, ts: nowSeconds(), isMissing: false });

	// A new image under a different name leaves the old file behind; remove it if unused.
	if (old?.fileName && old.fileName.toLowerCase() !== p.fileName.toLowerCase()) await releaseFile(db, old.fileName);
	return saved;
};

/** Deletes the picture's row, and its file if no other picture uses it. */
export const destroyPicture = async (db: CurationDb, id: number): Promise<void> => {
	const old = getPicture(db, id);
	if (!old) throw new InputError('Picture not found.');
	db.delete(pictures).where(eq(pictures.id, id)).run();
	await releaseFile(db, old.fileName);
};

/** Missing: rows whose file isn't there. Orphans: files no row uses. */
export const auditPictures = async (db: CurationDb): Promise<AuditList> => {
	const files = await listPicFiles();
	const fileSet = new Set(files);
	const all = getAllPictures(db);
	const used = new Set(all.map((p) => p.fileName));
	return {
		missing: all.filter((p) => !fileSet.has(p.fileName)).map((p) => ({ ...p, isMissing: true })),
		orphans: files.filter((f) => !used.has(f))
	};
};

/** Flags missing rows and adds orphan files as new pictures (Seq 0), like the old CleanPics. */
export const cleanPictures = async (db: CurationDb): Promise<AdminPicture[]> => {
	const { missing, orphans } = await auditPictures(db);
	const missingIds = new Set(missing.map((p) => p.id));
	db.transaction((tx) => {
		for (const p of getAllPictures(db))
			tx.update(pictures).set({ isMissing: missingIds.has(p.id) }).where(eq(pictures.id, p.id)).run();
		for (const fileName of orphans)
			tx.insert(pictures).values({ fileName, seq: 0, ts: 0, keywords: [] }).run();
	});
	return getAllPictures(db);
};

/** Renumbers Seq from 100 in steps of 10, keeping the current order. */
export const resequencePictures = (db: CurationDb): AdminPicture[] => {
	db.transaction((tx) => {
		getAllPictures(db).forEach((p, i) =>
			tx.update(pictures).set({ seq: 100 + i * 10 }).where(eq(pictures.id, p.id)).run()
		);
	});
	return getAllPictures(db);
};

/** Deletes the rows flagged missing (by Clean List); their files are already gone. Returns the new list. */
export const removeMissingPictures = (db: CurationDb): AdminPicture[] => {
	db.delete(pictures).where(eq(pictures.isMissing, true)).run();
	return getAllPictures(db);
};
