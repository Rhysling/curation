import { existsSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dirs = vi.hoisted(() => ({ data: '' }));
vi.mock('../config.ts', () => ({
	dataDir: () => dirs.data,
	picsDir: () => `${dirs.data}/pics`
}));

const { closeDb, getDb } = await import('../db/index.ts');
const { closeTrafficDb } = await import('../traffic/db.ts');
const backups = await import('./backups.ts');
const { makeDataDir } = await import('./test-setup.ts');

const count = () => (getDb().$client.prepare('SELECT count(*) AS n FROM Pictures').get() as { n: number }).n;
const addPic = (name: string) =>
	getDb().$client.prepare(`INSERT INTO Pictures (FileName, Seq, Ts, Keywords) VALUES (?, 100, 0, '[]')`).run(name);

beforeAll(() => {
	dirs.data = makeDataDir('curation-backups-');
	addPic('a.png');
});

afterAll(() => {
	closeDb();
	closeTrafficDb();
	rmSync(dirs.data, { recursive: true, force: true });
});

describe('database backups', () => {
	it('only accepts backup-style names', () => {
		expect(backups.isBackupName('curation_2026-01-02_03-04-05.db')).toBe(true);
		expect(backups.isBackupName('traffic_2026-01-02_03-04-05.db')).toBe(true);
		for (const n of ['curation.db', '../curation_2026-01-02_03-04-05.db', 'traffic_x.db', 'other_2026-01-02_03-04-05.db', 'curation_2026-01-02_03-04-05.db.bak'])
			expect(backups.isBackupName(n), n).toBe(false);
	});

	it('backs up, lists (live first, newest next) and restores', async () => {
		const first = await backups.backupNow();
		expect(backups.isBackupName(first)).toBe(true);

		addPic('b.png');
		expect(count()).toBe(2);
		const second = await backups.backupNow(); // same second as `first`: waits for the next
		expect(second).not.toBe(first);

		const list = await backups.listBackups();
		expect(list.map((f) => f.name)).toEqual(['curation.db', second, first]);
		expect(list[0].isLive).toBe(true);

		const safety = await backups.restoreBackup(first);
		expect(count()).toBe(1); // the connection reopened on the restored file
		expect(existsSync(path.join(backups.backupsDir(), safety))).toBe(true);
	}, 10_000);

	it('downloads the live database as a snapshot, and backups as files', async () => {
		const live = await backups.readBackup('curation.db');
		expect(live.subarray(0, 15).toString()).toBe('SQLite format 3');
		const backup = (await backups.listBackups()).find((f) => !f.isLive)!;
		expect((await backups.readBackup(backup.name)).length).toBe(backup.size);
		await expect(backups.readBackup('../curation.db')).rejects.toThrow(/Unknown/);
		// No temp files left behind.
		expect(readdirSync(backups.backupsDir()).every((n) => backups.isBackupName(n))).toBe(true);
	});

	it('backs up and restores traffic.db too', async () => {
		const { getTrafficDb } = await import('../traffic/db.ts');
		const salts = () => (getTrafficDb().prepare('SELECT count(*) AS n FROM Salts').get() as { n: number }).n;
		getTrafficDb().prepare("INSERT INTO Salts (Day, Salt) VALUES ('2026-01-01', x'00')").run();
		const name = await backups.backupNow('traffic');
		expect(name).toMatch(/^traffic_/);
		getTrafficDb().prepare("INSERT INTO Salts (Day, Salt) VALUES ('2026-01-02', x'00')").run();
		expect(salts()).toBe(2);
		await backups.restoreBackup(name);
		expect(salts()).toBe(1);
		expect((await backups.listBackups()).filter((f) => f.isLive).map((f) => f.name)).toEqual(['curation.db', 'traffic.db']);
	}, 10_000);

	it('deletes backups but never the live file', async () => {
		const backup = (await backups.listBackups()).find((f) => !f.isLive)!;
		await backups.deleteBackup(backup.name);
		expect((await backups.listBackups()).some((f) => f.name === backup.name)).toBe(false);
		await expect(backups.deleteBackup('curation.db')).rejects.toThrow();
		await expect(backups.restoreBackup('curation.db')).rejects.toThrow();
	});
});
