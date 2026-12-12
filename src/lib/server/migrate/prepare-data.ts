import { existsSync, readdirSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { getSlug, THUMB_WIDTHS, thumbUrl } from '#lib/pictures.ts';
import { isValidPicFileName } from '../pic-names.ts';

/*
	Checks and prepares a data folder (curation.db, traffic.db, pics/) copied from the old
	Azure site before it goes onto the Fly volume. Run by scripts/prepare-data.ts; see
	docs/runbook.md "Loading production data". Plain Node: no app config or $app imports.

	Always works on a copy: it switches the databases to WAL and, with fix, changes them.
*/

export type Level = 'error' | 'warning';
export type Finding = { level: Level; message: string };

export type PrepareReport = {
	findings: Finding[];
	fixed: string[];
	stats: Record<string, number>;
	/** File names of the public pictures (not deleted, not missing, file present). */
	publicFiles: string[];
};

/** Volume is 3 GB; leave room for backups, thumbnails and growth. */
const SIZE_WARN_BYTES = 1.5 * 1024 ** 3;

const REQUIRED_COLUMNS: Record<string, string[]> = {
	Pictures: ['Id', 'FileName', 'Seq', 'Ts', 'Title', 'Description', 'Keywords', 'Link', 'IsMissing', 'IsDeleted', 'IsRss'],
	Users: ['Id', 'Email', 'FullName', 'PwHash', 'Token', 'IsAdmin', 'HasPw', 'IsDisabled', 'IsDeleted']
};

type PictureRow = {
	Id: number;
	FileName: string;
	Keywords: string;
	IsMissing: number;
	IsDeleted: number;
};

type UserRow = {
	Id: number;
	Email: string;
	PwHash: string;
	IsAdmin: number;
	IsDisabled: number;
	IsDeleted: number;
};

const columnsOf = (db: Database.Database, table: string): string[] =>
	(db.pragma(`table_info("${table}")`) as { name: string }[]).map((c) => c.name);

const integrityOk = (db: Database.Database) => db.pragma('integrity_check', { simple: true }) === 'ok';

/** Opens a database in WAL mode, as the app runs it. Switch first: later it can fail as "locked". */
const openWal = (file: string) => {
	const db = new Database(file);
	db.pragma('journal_mode = WAL');
	return db;
};

/** Leaves a single self-contained .db file: the log folded in and removed on close. */
const finish = (db: Database.Database) => {
	db.pragma('wal_checkpoint(TRUNCATE)');
	db.close();
};

const isStringArrayJson = (s: string) => {
	try {
		const v: unknown = JSON.parse(s);
		return Array.isArray(v) && v.every((x) => typeof x === 'string');
	} catch {
		return false;
	}
};

export const prepareData = (dir: string, { fix = false } = {}): PrepareReport => {
	const findings: Finding[] = [];
	const fixed: string[] = [];
	const stats: Record<string, number> = {};
	const publicFiles: string[] = [];
	const error = (message: string) => findings.push({ level: 'error', message });
	const warn = (message: string) => findings.push({ level: 'warning', message });
	const report = () => ({ findings, fixed, stats, publicFiles });

	// ---- curation.db ----

	const curationFile = path.join(dir, 'curation.db');
	if (!existsSync(curationFile)) {
		error(`${curationFile} not found.`);
		return report();
	}
	const db = openWal(curationFile);
	try {
		if (!integrityOk(db)) {
			error('curation.db fails PRAGMA integrity_check.');
			return report();
		}
		for (const [table, required] of Object.entries(REQUIRED_COLUMNS)) {
			const have = columnsOf(db, table);
			if (!have.length) error(`curation.db has no ${table} table.`);
			else {
				const missing = required.filter((c) => !have.includes(c));
				if (missing.length) error(`${table} lacks column(s): ${missing.join(', ')}.`);
			}
		}
		if (findings.length) return report();

		// ---- pictures vs files ----

		const picsDir = path.join(dir, 'pics');
		const entries = existsSync(picsDir) ? readdirSync(picsDir, { withFileTypes: true }) : [];
		if (!existsSync(picsDir)) error(`${picsDir} not found.`);
		const files = entries.filter((e) => e.isFile()).map((e) => e.name);
		const imageFiles = files.filter(isValidPicFileName);
		for (const f of files.filter((f) => !isValidPicFileName(f)))
			warn(`pics/${f} is not a servable image name (ignored by the site).`);
		const fileSet = new Set(imageFiles);
		const byLower = new Map<string, string[]>();
		for (const f of imageFiles) byLower.set(f.toLowerCase(), [...(byLower.get(f.toLowerCase()) ?? []), f]);

		const rows = db
			.prepare('SELECT Id, FileName, Keywords, IsMissing, IsDeleted FROM Pictures ORDER BY Id')
			.all() as PictureRow[];
		const usedNames = new Set(rows.map((r) => r.FileName).filter(Boolean));
		const setMissing = db.prepare('UPDATE Pictures SET IsMissing = ? WHERE Id = ?');
		const slugs = new Map<string, number[]>();
		/** Files that a case-mismatched row will take (not orphans). */
		const claimed = new Set<string>();

		for (const r of rows) {
			const label = `Picture ${r.Id} (${r.FileName || 'no file'})`;
			const deleted = !!r.IsDeleted;
			const note = deleted ? warn : error;

			if (!isStringArrayJson(r.Keywords)) error(`${label}: Keywords is not a JSON list of text: ${r.Keywords}`);
			if (!r.FileName) {
				if (!deleted) error(`${label}: has no file name but is not deleted.`);
				continue;
			}
			if (!isValidPicFileName(r.FileName)) {
				note(`${label}: file name is not allowed (needs .jpg/.jpeg/.png/.gif, no path).`);
				continue;
			}
			if (!deleted) {
				const key = getSlug(r.FileName).toLowerCase();
				slugs.set(key, [...(slugs.get(key) ?? []), r.Id]);
			}

			let present = fileSet.has(r.FileName);
			let caseNoted = false;
			if (!present) {
				// Azure (Windows) matched names case-insensitively; Linux on Fly does not.
				const other = (byLower.get(r.FileName.toLowerCase()) ?? []).filter((f) => !usedNames.has(f));
				if (other.length === 1) {
					if (fix) {
						renameSync(path.join(picsDir, other[0]), path.join(picsDir, r.FileName));
						fileSet.delete(other[0]);
						fileSet.add(r.FileName);
						fixed.push(`Renamed pics/${other[0]} to ${r.FileName} to match ${label}.`);
						present = true;
					} else {
						note(`${label}: the file on disk is ${other[0]} (letter case differs; fails on Linux). --fix renames it.`);
						caseNoted = true;
						claimed.add(other[0]);
					}
				}
			}

			if (present) {
				if (r.IsMissing) warn(`${label}: file is present but flagged IsMissing (hidden). Admin Pics → Clean List clears it.`);
				if (!deleted && !r.IsMissing) publicFiles.push(r.FileName);
			} else if (!caseNoted) {
				if (r.IsMissing || deleted) warn(`${label}: file not found (already ${deleted ? 'deleted' : 'flagged missing'}).`);
				else if (fix) {
					setMissing.run(1, r.Id);
					fixed.push(`Flagged ${label} IsMissing: file not found.`);
				} else error(`${label}: file not found. --fix flags it IsMissing (hidden).`);
			}
		}

		for (const [slug, ids] of slugs)
			if (ids.length > 1) error(`Pictures ${ids.join(', ')} share the slug "${slug}" (case-insensitive); only one can be reached.`);
		for (const f of fileSet) if (!usedNames.has(f) && !claimed.has(f)) warn(`pics/${f} is not used by any picture. Admin Pics → Clean List adds it.`);

		let picBytes = 0;
		for (const f of files) picBytes += statSync(path.join(picsDir, f)).size;

		// ---- users ----

		const users = db.prepare('SELECT Id, Email, PwHash, IsAdmin, IsDisabled, IsDeleted FROM Users').all() as UserRow[];
		const active = users.filter((u) => !u.IsDisabled && !u.IsDeleted && u.PwHash);
		for (const u of active)
			if (!u.PwHash.startsWith('$2')) warn(`User ${u.Id} (${u.Email}): password hash is not bcrypt; they can't sign in.`);
		if (!active.some((u) => u.IsAdmin && u.PwHash.startsWith('$2')))
			error('No enabled admin with a password: no one could sign in to Admin.');

		Object.assign(stats, {
			pictures: rows.length,
			publicPictures: publicFiles.length,
			deletedPictures: rows.filter((r) => r.IsDeleted).length,
			missingPictures: (db.prepare('SELECT COUNT(*) n FROM Pictures WHERE IsMissing = 1').get() as { n: number }).n,
			picFiles: files.length,
			picMegabytes: Math.round(picBytes / 1024 / 1024),
			users: users.length,
			activeUsers: active.length
		});
		if (picBytes > SIZE_WARN_BYTES)
			warn(`pics/ is ${stats.picMegabytes} MB; the 3 GB volume also holds backups and thumbnails. Consider extending it.`);
	} finally {
		if (db.open) finish(db);
	}

	// ---- traffic.db (optional: the app creates an empty one) ----

	const trafficFile = path.join(dir, 'traffic.db');
	if (!existsSync(trafficFile)) warn('traffic.db not found; the site starts with empty analytics.');
	else {
		const tdb = openWal(trafficFile);
		try {
			if (!integrityOk(tdb)) error('traffic.db fails PRAGMA integrity_check.');
			else if (!columnsOf(tdb, 'Events').length) warn('traffic.db has no Events table; the app will create it.');
			else stats.trafficEvents = (tdb.prepare('SELECT COUNT(*) n FROM Events').get() as { n: number }).n;
		} finally {
			finish(tdb);
		}
	}

	return report();
};

/**
 * Requests every thumbnail of the given pictures from a running site, so the server makes them
 * now rather than on visitors' first views. Returns the failures.
 */
export const warmThumbs = async (
	origin: string,
	fileNames: string[],
	fetchFn: typeof fetch = fetch,
	concurrency = 3
): Promise<string[]> => {
	const urls = fileNames.flatMap((f) => THUMB_WIDTHS.map((w) => new URL(thumbUrl(f, w), origin).href));
	const failures: string[] = [];
	let next = 0;
	const worker = async () => {
		while (next < urls.length) {
			const url = urls[next++];
			try {
				const res = await fetchFn(url);
				await res.arrayBuffer();
				if (!res.ok) failures.push(`${url}: ${res.status}`);
			} catch (e) {
				failures.push(`${url}: ${e instanceof Error ? e.message : String(e)}`);
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
	return failures;
};
