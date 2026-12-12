import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dirs = vi.hoisted(() => ({ data: '' }));
vi.mock('../config.ts', () => ({
	dataDir: () => dirs.data,
	picsDir: () => `${dirs.data}/pics`
}));

const { closeDb } = await import('../db/index.ts');
const { closeTrafficDb } = await import('../traffic/db.ts');
const { backupsDir } = await import('./backups.ts');
const nightly = await import('./nightly.ts');
const { makeDataDir } = await import('./test-setup.ts');

beforeAll(() => {
	dirs.data = makeDataDir('curation-nightly-');
});

afterAll(() => {
	closeDb();
	closeTrafficDb();
	rmSync(dirs.data, { recursive: true, force: true });
});

describe('nightly backup', () => {
	it('snapshots both databases and records the run', async () => {
		const run = await nightly.runBackup();
		expect(run.ok).toBe(true);
		expect(run.message).toMatch(/^Backed up curation_[\d_-]+\.db, traffic_[\d_-]+\.db\.$/);
		expect(JSON.parse(readFileSync(path.join(backupsDir(), 'last-run.json'), 'utf8')).ok).toBe(true);
		expect(await nightly.readLastRun()).toEqual(run);
	});

	it(`prunes local backups older than ${nightly.RETENTION_DAYS} days`, async () => {
		const old = path.join(backupsDir(), 'curation_2020-01-01_00-00-00.db');
		writeFileSync(old, 'old');
		const run = await nightly.runBackup();
		expect(run).toMatchObject({ ok: true, pruned: 1 });
		expect(existsSync(old)).toBe(false);
	});

	it('shares one run between concurrent calls', async () => {
		const [a, b] = await Promise.all([nightly.runBackup(), nightly.runBackup()]);
		expect(a).toBe(b);
	});
});
