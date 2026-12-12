import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import sharp from 'sharp';

/** A throwaway data folder: curation.db from schema.sql (plus `sql`) and an empty pics/. */
export const makeDataDir = (prefix: string, sql = ''): string => {
	const dir = mkdtempSync(path.join(tmpdir(), prefix));
	mkdirSync(path.join(dir, 'pics'));
	const raw = new Database(path.join(dir, 'curation.db'));
	raw.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
	if (sql) raw.exec(sql);
	raw.close();
	return dir;
};

export const imageBytes = (format: 'png' | 'jpeg' | 'gif', color = '#3366aa'): Promise<Buffer> =>
	sharp({ create: { width: 8, height: 8, channels: 3, background: color } })
		.toFormat(format)
		.toBuffer();
