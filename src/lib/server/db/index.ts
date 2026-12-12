import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { dataDir } from '../config.ts';
import * as schema from './schema.ts';

export type CurationDb = ReturnType<typeof openCurationDb>;

/** Opens curation.db at the given path. The file must already exist (it is never created implicitly). */
export const openCurationDb = (file: string) => {
	const sqlite = new Database(file, { fileMustExist: true });
	// The volume is a local disk (unlike Azure's network share), so WAL is safe and lets reads run during writes.
	sqlite.pragma('journal_mode = WAL');
	sqlite.pragma('busy_timeout = 5000');
	return drizzle({ client: sqlite, schema });
};

let db: CurationDb | undefined;

/** The app's curation.db (DATA_DIR/curation.db), opened on first use. */
export const getDb = (): CurationDb => (db ??= openCurationDb(path.join(dataDir(), 'curation.db')));

/** Closes curation.db (before a restore replaces the file); the next getDb() reopens it. */
export const closeDb = (): void => {
	db?.$client.close();
	db = undefined;
};
