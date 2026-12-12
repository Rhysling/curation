import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
	R2_ACCESS_KEY_ID,
	R2_ACCOUNT_ID,
	R2_BUCKET,
	R2_SECRET_ACCESS_KEY
} from '$app/env/private';
import { backupNow, backupsDir, backupTime, DB_KINDS, isBackupName, restoreBackup } from '../admin/backups.ts';
import { InputError } from '../admin/http.ts';
import { listPicFiles, picPath, writePicFile } from '../pic-files.ts';
import { r2Store, type ObjectStore } from './store.ts';

/*
	Nightly backups (docs/runbook.md). Each run:
	1. VACUUM INTO local snapshots of curation.db and traffic.db (DATA_DIR/backups/);
	2. if R2 is configured, uploads them to db/ and mirrors DATA_DIR/pics to pics/; a picture
	   removed here is moved to pics-removed/<day>/ rather than deleted;
	3. prunes local backups, db/ and pics-removed/ older than RETENTION_DAYS.
	Thumbnails aren't backed up: they're remade on demand.
*/

export const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
/** Daily run time, UTC: 10:30 is 2:30 or 3:30 in the morning in California. */
const RUN_AT_UTC = { hour: 10, minute: 30 };

const DB_PREFIX = 'db/';
const PICS_PREFIX = 'pics/';
const REMOVED_PREFIX = 'pics-removed/';

export type OffsiteRun = {
	at: string;
	ok: boolean;
	offsite: boolean;
	message: string;
	dbUploaded: string[];
	picsUploaded: number;
	picsRemoved: number;
	pruned: number;
};

export const getStore = (): ObjectStore | null =>
	R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET
		? r2Store({
				accountId: R2_ACCOUNT_ID,
				accessKeyId: R2_ACCESS_KEY_ID,
				secretAccessKey: R2_SECRET_ACCESS_KEY,
				bucket: R2_BUCKET
			})
		: null;

const statusFile = () => path.join(backupsDir(), 'last-run.json');

export const readLastRun = async (): Promise<OffsiteRun | null> => {
	try {
		return JSON.parse(await readFile(statusFile(), 'utf8')) as OffsiteRun;
	} catch {
		return null;
	}
};

// ---- Pictures ----

const contentType = (file: string) =>
	({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif' })[
		path.extname(file).toLowerCase()
	] ?? 'application/octet-stream';

/** Uploads new or changed pictures; moves remote ones no longer here to pics-removed/<day>/. */
export const syncPics = async (store: ObjectStore, now: Date) => {
	const remote = new Map((await store.list(PICS_PREFIX)).map((o) => [o.key.slice(PICS_PREFIX.length), o]));
	let uploaded = 0;
	for (const file of await listPicFiles()) {
		const full = picPath(file);
		if (!full) continue;
		const info = await stat(full);
		const r = remote.get(file);
		remote.delete(file);
		// A replaced picture keeps its name but gets a newer mtime (and usually another size).
		if (r && r.size === info.size && r.lastModified >= info.mtime) continue;
		await store.put(PICS_PREFIX + file, await readFile(full), contentType(file));
		uploaded++;
	}
	const day = now.toISOString().slice(0, 10);
	for (const file of remote.keys()) {
		const body = await store.get(PICS_PREFIX + file);
		if (body) await store.put(`${REMOVED_PREFIX}${day}/${file}`, body, contentType(file));
		await store.delete(PICS_PREFIX + file);
	}
	return { uploaded, removed: remote.size };
};

/** Downloads remote pictures missing here (after a volume loss). Returns how many. */
export const restoreMissingPics = async (store: ObjectStore): Promise<number> => {
	const local = new Set(await listPicFiles());
	let restored = 0;
	for (const o of await store.list(PICS_PREFIX)) {
		const file = o.key.slice(PICS_PREFIX.length);
		if (local.has(file) || !picPath(file)) continue;
		const body = await store.get(o.key);
		if (!body) continue;
		await writePicFile(file, body);
		restored++;
	}
	return restored;
};

// ---- Pruning ----

const listLocalBackups = async () => (await readdir(backupsDir()).catch(() => [] as string[])).filter(isBackupName);

const pruneLocal = async (cutoff: number) => {
	let n = 0;
	for (const f of await listLocalBackups())
		if (backupTime(f).getTime() < cutoff) {
			await rm(path.join(backupsDir(), f), { force: true });
			n++;
		}
	return n;
};

const pruneRemote = async (store: ObjectStore, cutoff: number) => {
	let n = 0;
	for (const o of await store.list(DB_PREFIX))
		if (backupTime(o.key).getTime() < cutoff) {
			await store.delete(o.key);
			n++;
		}
	for (const o of await store.list(REMOVED_PREFIX)) {
		const day = o.key.slice(REMOVED_PREFIX.length, REMOVED_PREFIX.length + 10);
		if (new Date(`${day}T00:00:00Z`).getTime() < cutoff) {
			await store.delete(o.key);
			n++;
		}
	}
	return n;
};

// ---- The nightly run ----

let running: Promise<OffsiteRun> | null = null;

/** Runs the backup now (nightly, or Admin → Databases). Concurrent calls share one run. */
export const runBackup = (store: ObjectStore | null = getStore(), now = new Date()): Promise<OffsiteRun> =>
	(running ??= doRun(store, now).finally(() => (running = null)));

const doRun = async (store: ObjectStore | null, now: Date): Promise<OffsiteRun> => {
	const run: OffsiteRun = {
		at: now.toISOString(),
		ok: false,
		offsite: !!store,
		message: '',
		dbUploaded: [],
		picsUploaded: 0,
		picsRemoved: 0,
		pruned: 0
	};
	try {
		const names: string[] = [];
		for (const kind of DB_KINDS) names.push(await backupNow(kind));
		const cutoff = now.getTime() - RETENTION_DAYS * DAY_MS;

		if (store) {
			for (const name of names) {
				await store.put(DB_PREFIX + name, await readFile(path.join(backupsDir(), name)), 'application/vnd.sqlite3');
				run.dbUploaded.push(name);
			}
			const pics = await syncPics(store, now);
			run.picsUploaded = pics.uploaded;
			run.picsRemoved = pics.removed;
			run.pruned += await pruneRemote(store, cutoff);
		}
		run.pruned += await pruneLocal(cutoff);
		run.ok = true;
		run.message = store
			? `Backed up ${names.join(', ')} and ${run.picsUploaded} new or changed picture(s) to R2.`
			: `Backed up ${names.join(', ')} locally (R2 is not configured).`;
	} catch (e) {
		run.message = e instanceof Error ? e.message : String(e);
	}
	await mkdir(backupsDir(), { recursive: true });
	await writeFile(statusFile(), JSON.stringify(run, null, '\t')).catch(() => {});
	return run;
};

// ---- Off-site database backups (Admin → Databases) ----

const requireStore = () => {
	const store = getStore();
	if (!store) throw new InputError('Off-site backups are not configured (R2_* secrets).');
	return store;
};

export const listOffsiteBackups = async () =>
	(await requireStore().list(DB_PREFIX))
		.map((o) => ({ name: o.key.slice(DB_PREFIX.length), size: o.size }))
		.filter((f) => isBackupName(f.name))
		.sort((a, b) => backupTime(b.name).getTime() - backupTime(a.name).getTime() || a.name.localeCompare(b.name));

export const readOffsiteBackup = async (name: string): Promise<Uint8Array> => {
	if (!isBackupName(name)) throw new InputError('Unknown backup.');
	const body = await requireStore().get(DB_PREFIX + name);
	if (!body) throw new InputError('Backup not found.');
	return body;
};

/** Copies an R2 backup into the local backups, then restores it (which backs up the live DB first). */
export const restoreOffsiteBackup = async (name: string): Promise<string> => {
	const body = await readOffsiteBackup(name);
	await mkdir(backupsDir(), { recursive: true });
	const local = path.join(backupsDir(), name);
	if (!(await stat(local).catch(() => null))) await writeFile(local, body);
	return restoreBackup(name);
};

export const restoreMissingPicsFromOffsite = () => restoreMissingPics(requireStore());

// ---- Schedule ----

let scheduled = false;

const msUntilNextRun = (now = new Date()) => {
	const next = new Date(now);
	next.setUTCHours(RUN_AT_UTC.hour, RUN_AT_UTC.minute, 0, 0);
	if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
	return next.getTime() - now.getTime();
};

/** Starts the daily run (from hooks.server.ts init). */
export const startBackupSchedule = (): void => {
	if (scheduled) return;
	scheduled = true;
	const tick = async () => {
		const run = await runBackup();
		(run.ok ? console.info : console.error)(`Nightly backup: ${run.message}`);
		setTimeout(tick, msUntilNextRun()).unref();
	};
	setTimeout(tick, msUntilNextRun()).unref();
};
