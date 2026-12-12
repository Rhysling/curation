import { existsSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dirs = vi.hoisted(() => ({ data: '' }));
vi.mock('../config.ts', () => ({
	dataDir: () => dirs.data,
	picsDir: () => `${dirs.data}/pics`
}));

const { closeDb } = await import('../db/index.ts');
const { closeTrafficDb } = await import('../traffic/db.ts');
const { backupsDir, backupTime } = await import('../admin/backups.ts');
const offsite = await import('./offsite.ts');
const { memoryStore, parseListPage } = await import('./store.ts');
const { makeDataDir } = await import('../admin/test-setup.ts');

const pic = (name: string) => path.join(dirs.data, 'pics', name);
const DAY = 86_400_000;

beforeAll(() => {
	dirs.data = makeDataDir('curation-offsite-');
	writeFileSync(pic('a.png'), 'aaa');
	writeFileSync(pic('b.jpg'), 'bbbb');
});

afterAll(() => {
	closeDb();
	closeTrafficDb();
	rmSync(dirs.data, { recursive: true, force: true });
});

describe('nightly backup', () => {
	// Backup names use the real clock, so the test does too.
	const t0 = new Date();
	const day = (d: Date) => d.toISOString().slice(0, 10);
	let clock = t0;
	const store = memoryStore(() => clock);

	it('snapshots both databases, uploads them and mirrors the pictures', async () => {
		const run = await offsite.runBackup(store, t0);
		expect(run).toMatchObject({ ok: true, offsite: true, picsUploaded: 2, picsRemoved: 0 });
		expect(run.dbUploaded.map((n) => n.split('_')[0])).toEqual(['curation', 'traffic']);
		expect([...store.objects.keys()].filter((k) => k.startsWith('db/'))).toHaveLength(2);
		expect(new TextDecoder().decode((await store.get('pics/b.jpg'))!)).toBe('bbbb');
		expect(JSON.parse(readFileSync(path.join(backupsDir(), 'last-run.json'), 'utf8')).ok).toBe(true);
	});

	it('uploads only new or changed pictures; removed ones move to pics-removed/<day>/', async () => {
		clock = new Date(t0.getTime() + DAY);
		writeFileSync(pic('a.png'), 'a changed');
		// Newer than the copy uploaded at t0, older than this run.
		utimesSync(pic('a.png'), clock, new Date(clock.getTime() - 1000));
		rmSync(pic('b.jpg'));
		writeFileSync(pic('c.gif'), 'c');

		const { uploaded, removed } = await offsite.syncPics(store, clock);
		expect({ uploaded, removed }).toEqual({ uploaded: 2, removed: 1 });
		expect(await store.get('pics/b.jpg')).toBeNull();
		expect(await store.get(`pics-removed/${day(clock)}/b.jpg`)).not.toBeNull();
		expect(new TextDecoder().decode((await store.get('pics/a.png'))!)).toBe('a changed');
		expect((await offsite.syncPics(store, clock)).uploaded).toBe(0);
	});

	it('restores pictures missing locally', async () => {
		rmSync(pic('c.gif'));
		expect(await offsite.restoreMissingPics(store)).toBe(1);
		expect(readFileSync(pic('c.gif'), 'utf8')).toBe('c');
	});

	it(`prunes backups and removed pictures older than ${offsite.RETENTION_DAYS} days, locally and in R2`, async () => {
		const old = 'curation_2020-01-01_00-00-00.db';
		writeFileSync(path.join(backupsDir(), old), 'old');
		await store.put(`db/${old}`, new Uint8Array([1]));
		await store.put('pics-removed/2020-01-01/x.png', new Uint8Array([1]));
		clock = new Date();
		const run = await offsite.runBackup(store, clock);
		expect(run).toMatchObject({ ok: true, pruned: 3 });
		expect(existsSync(path.join(backupsDir(), old))).toBe(false);
		expect(await store.get(`db/${old}`)).toBeNull();
		expect(await store.get('pics-removed/2020-01-01/x.png')).toBeNull();
		expect(await store.get(`pics-removed/${day(new Date(t0.getTime() + DAY))}/b.jpg`)).not.toBeNull();
		expect([...store.objects.keys()].filter((k) => k.startsWith('db/'))).toHaveLength(4);
	});

	it('without R2, backs up locally only', async () => {
		const run = await offsite.runBackup(null);
		expect(run).toMatchObject({ ok: true, offsite: false });
		expect(run.message).toMatch(/not configured/);
	});

	it('records a failed run', async () => {
		const broken = { ...memoryStore(), put: async () => Promise.reject(new Error('R2 PUT failed: 403 AccessDenied')) };
		const run = await offsite.runBackup(broken);
		expect(run).toMatchObject({ ok: false, message: 'R2 PUT failed: 403 AccessDenied' });
		expect(existsSync(path.join(backupsDir(), 'last-run.json'))).toBe(true);
	});
});

describe('R2 list parsing', () => {
	it('reads keys, sizes, dates and the continuation token', () => {
		const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>true</IsTruncated>
			<Contents><Key>pics/a&amp;b.png</Key><LastModified>2026-12-11T10:30:00.000Z</LastModified><Size>42</Size></Contents>
			<Contents><Key>db/curation_2026-12-11_10-30-00.db</Key><LastModified>2026-12-11T10:31:00.000Z</LastModified><Size>7</Size></Contents>
			<NextContinuationToken>abc=</NextContinuationToken></ListBucketResult>`;
		const page = parseListPage(xml);
		expect(page.next).toBe('abc=');
		expect(page.objects).toEqual([
			{ key: 'pics/a&b.png', size: 42, lastModified: new Date('2026-12-11T10:30:00Z') },
			{ key: 'db/curation_2026-12-11_10-30-00.db', size: 7, lastModified: new Date('2026-12-11T10:31:00Z') }
		]);
		expect(parseListPage('<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>')).toEqual({ objects: [] });
	});
});
