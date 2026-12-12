import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type { BackupFile } from '#lib/admin/types.ts';
import { dataDir } from '../config.ts';
import { closeDb, getDb } from '../db/index.ts';
import { closeTrafficDb, getTrafficDb } from '../traffic/db.ts';
import { InputError } from './http.ts';

/*
	Local SQLite backups in DATA_DIR/backups/, ported from the .NET DbController:
	backup = VACUUM INTO <kind>_yyyy-MM-dd_HH-mm-ss.db (UTC), restore = take a fresh backup, then
	replace the live file. The file name's prefix picks the database. Phase 6 adds off-site copies.
*/

type Kind = 'curation' | 'traffic';

const KINDS: Record<Kind, { client: () => Database.Database; close: () => void }> = {
	curation: { client: () => getDb().$client, close: closeDb },
	traffic: { client: getTrafficDb, close: closeTrafficDb }
};

export const DB_KINDS = Object.keys(KINDS) as Kind[];

const BACKUP_NAME = /^(curation|traffic)_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.db$/;

export const backupsDir = (): string => path.join(dataDir(), 'backups');
const liveFile = (kind: Kind) => path.join(dataDir(), `${kind}.db`);
const liveName = (kind: Kind) => `${kind}.db`;

export const isBackupName = (name: string): boolean => BACKUP_NAME.test(name);

/** When a backup was taken, from its name (UTC); Invalid Date for other names. */
export const backupTime = (name: string): Date => {
	const m = name.match(/_(\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})\.db$/);
	return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`) : new Date(NaN);
};

const kindOf = (name: string): Kind | undefined =>
	(Object.keys(KINDS) as Kind[]).find((k) => name === liveName(k) || (isBackupName(name) && name.startsWith(`${k}_`)));

const stamp = (d = new Date()) => d.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');

const sqlString = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Consistent copy of a live database, safe while it's in use. */
const vacuumInto = (kind: Kind, file: string) => KINDS[kind].client().exec(`VACUUM INTO ${sqlString(file)}`);

/** Live databases first, then backups newest first. */
export const listBackups = async (): Promise<BackupFile[]> => {
	const live: BackupFile[] = [];
	for (const kind of Object.keys(KINDS) as Kind[]) {
		const info = await stat(liveFile(kind)).catch(() => null);
		if (info) live.push({ name: liveName(kind), size: info.size, isLive: true });
	}
	const names = (await readdir(backupsDir()).catch(() => [] as string[])).filter(isBackupName);
	const backups = await Promise.all(
		names.map(async (name) => ({ name, size: (await stat(path.join(backupsDir(), name))).size, isLive: false }))
	);
	backups.sort((a, b) => b.name.slice(b.name.indexOf('_')).localeCompare(a.name.slice(a.name.indexOf('_'))));
	return [...live, ...backups];
};

export const backupNow = async (kind: Kind = 'curation'): Promise<string> => {
	await mkdir(backupsDir(), { recursive: true });
	// Names are to the second: if one was just made (e.g. Backup, then Restore), wait for the next.
	for (;;) {
		const now = new Date();
		const name = `${kind}_${stamp(now)}.db`;
		const file = path.join(backupsDir(), name);
		if (!(await stat(file).catch(() => null))) {
			vacuumInto(kind, file);
			return name;
		}
		await new Promise((r) => setTimeout(r, 1000 - now.getMilliseconds() + 5));
	}
};

/** Bytes of a live database (as a fresh snapshot) or of a backup file. */
export const readBackup = async (name: string): Promise<Buffer> => {
	const kind = kindOf(name);
	if (!kind) throw new InputError('Unknown database file.');
	if (isBackupName(name)) return readFile(path.join(backupsDir(), name));

	const tmp = path.join(backupsDir(), `.download-${process.pid}-${Date.now()}.db`);
	await mkdir(backupsDir(), { recursive: true });
	try {
		vacuumInto(kind, tmp);
		return await readFile(tmp);
	} finally {
		await rm(tmp, { force: true });
	}
};

/** Backs up the live database, then replaces it with the chosen backup. Returns the safety backup's name. */
export const restoreBackup = async (name: string): Promise<string> => {
	const kind = isBackupName(name) ? kindOf(name) : undefined;
	if (!kind) throw new InputError('Only backup files can be restored.');
	const src = path.join(backupsDir(), name);
	if (!(await stat(src).catch(() => null))) throw new InputError('Backup not found.');

	const safety = await backupNow(kind);
	// better-sqlite3 is synchronous, so no query is running while the file is swapped.
	KINDS[kind].close();
	const live = liveFile(kind);
	await rm(`${live}-wal`, { force: true });
	await rm(`${live}-shm`, { force: true });
	await copyFile(src, live);
	return safety;
};

export const deleteBackup = async (name: string): Promise<void> => {
	if (!isBackupName(name)) throw new InputError('Only backup files can be deleted.');
	await rm(path.join(backupsDir(), name), { force: true });
};
