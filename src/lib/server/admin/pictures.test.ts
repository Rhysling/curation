import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyPicture } from '#lib/admin/types.ts';

const dirs = vi.hoisted(() => ({ data: '' }));
vi.mock('../config.ts', () => ({
	dataDir: () => dirs.data,
	picsDir: () => `${dirs.data}/pics`
}));

const { openCurationDb } = await import('../db/index.ts');
const admin = await import('./pictures.ts');
const { InputError } = await import('./http.ts');
const { makeDataDir, imageBytes } = await import('./test-setup.ts');
type CurationDb = ReturnType<typeof openCurationDb>;

let db: CurationDb;
const pic = (name: string) => path.join(dirs.data, 'pics', name);

beforeEach(async () => {
	db?.$client.close();
	dirs.data = makeDataDir(
		'curation-admin-pics-',
		`INSERT INTO Pictures (Id, FileName, Seq, Ts, Keywords) VALUES
			(1, 'one.png', 100, 1700000000, '["a"]'),
			(2, 'two.png', 110, 1700000100, '[]'),
			(3, 'gone.png', 120, 1700000200, '[]');`
	);
	writeFileSync(pic('one.png'), await imageBytes('png'));
	writeFileSync(pic('two.png'), await imageBytes('png'));
	writeFileSync(pic('stray.jpg'), await imageBytes('jpeg'));
	db = openCurationDb(path.join(dirs.data, 'curation.db'));
});

afterAll(() => {
	db?.$client.close();
	rmSync(dirs.data, { recursive: true, force: true });
});

const input = (fields: Record<string, unknown>) => admin.parsePictureInput({ seq: 100, ...fields });

describe('parsePictureInput', () => {
	it('cleans fields like the old UI did', () => {
		const p = input({ id: 4, fileName: ' x.png ', title: '  ', link: 'example.com', keywords: [' A ', '', 'b'] });
		expect(p).toMatchObject({ id: 4, fileName: 'x.png', title: null, link: 'https://example.com', keywords: ['a', 'b'] });
	});

	it('rejects bad values with a message', () => {
		expect(() => input({ seq: 1.5 })).toThrow(InputError);
		expect(() => input({ link: 'ftp://x' })).toThrow(/web address/);
		expect(() => input({ keywords: 'a,b' })).toThrow(/list/);
	});
});

describe('savePicture', () => {
	it('adds a picture without an image', async () => {
		const saved = await admin.savePicture(db, { ...emptyPicture(), title: 'New' });
		expect(saved.id).toBeGreaterThan(3);
		expect(admin.getPicture(db, saved.id)?.title).toBe('New');
	});

	it('renames the file with the row', async () => {
		const p = admin.getPicture(db, 1)!;
		await admin.savePicture(db, { ...p, fileName: 'uno.png' });
		expect(existsSync(pic('uno.png'))).toBe(true);
		expect(existsSync(pic('one.png'))).toBe(false);
		expect(admin.getPicture(db, 1)?.fileName).toBe('uno.png');
	});

	it('refuses a name another picture uses, or a file that already exists', async () => {
		const p = admin.getPicture(db, 1)!;
		await expect(admin.savePicture(db, { ...p, fileName: 'TWO.jpg' })).rejects.toThrow(/already named/);
		await expect(admin.savePicture(db, { ...p, fileName: 'stray.jpg' })).rejects.toThrow(/already exists/);
		expect(existsSync(pic('one.png'))).toBe(true);
	});

	it("refuses to rename a missing file", async () => {
		const p = admin.getPicture(db, 3)!;
		await expect(admin.savePicture(db, { ...p, fileName: 'back.png' })).rejects.toThrow(/missing/);
	});
});

describe('uploadPicture', () => {
	it('saves the image, sets ts to now and removes the old file', async () => {
		const before = Math.floor(Date.now() / 1000);
		const bytes = await imageBytes('jpeg', '#ff0000');
		const saved = await admin.uploadPicture(db, { ...admin.getPicture(db, 1)!, fileName: 'red.jpg' }, bytes);
		expect(saved.ts).toBeGreaterThanOrEqual(before);
		expect(readFileSync(pic('red.jpg')).equals(bytes)).toBe(true);
		expect(existsSync(pic('one.png'))).toBe(false);
	});

	it('checks the content is an image matching the extension', async () => {
		const p = { ...emptyPicture(), fileName: 'new.png' };
		await expect(admin.uploadPicture(db, p, new TextEncoder().encode('not an image'))).rejects.toThrow(/not a JPEG/);
		await expect(admin.uploadPicture(db, p, await imageBytes('jpeg'))).rejects.toThrow(/matching extension/);
		expect(existsSync(pic('new.png'))).toBe(false);
	});

	it('clears the missing flag', async () => {
		db.$client.exec('UPDATE Pictures SET IsMissing = 1 WHERE Id = 3');
		const saved = await admin.uploadPicture(db, admin.getPicture(db, 3)!, await imageBytes('png'));
		expect(saved.isMissing).toBe(false);
	});
});

describe('destroyPicture', () => {
	it('deletes the row and its file', async () => {
		await admin.destroyPicture(db, 2);
		expect(admin.getPicture(db, 2)).toBeUndefined();
		expect(existsSync(pic('two.png'))).toBe(false);
	});

	it('keeps a file another row still uses', async () => {
		db.$client.exec(`INSERT INTO Pictures (Id, FileName, Seq, Ts, Keywords) VALUES (9, 'two.png', 0, 0, '[]')`);
		await admin.destroyPicture(db, 2);
		expect(existsSync(pic('two.png'))).toBe(true);
	});
});

describe('audit, clean and resequence', () => {
	it('finds missing rows and orphan files', async () => {
		const audit = await admin.auditPictures(db);
		expect(audit.missing.map((p) => p.id)).toEqual([3]);
		expect(audit.orphans).toEqual(['stray.jpg']);
	});

	it('flags missing rows and adds orphans with Seq 0', async () => {
		const list = await admin.cleanPictures(db);
		expect(list.find((p) => p.id === 3)?.isMissing).toBe(true);
		expect(list.find((p) => p.fileName === 'stray.jpg')?.seq).toBe(0);
		expect((await admin.auditPictures(db)).orphans).toEqual([]);
	});

	it('removes rows flagged missing', async () => {
		await admin.cleanPictures(db);
		const list = admin.removeMissingPictures(db);
		expect(list.map((p) => p.id)).not.toContain(3);
		expect(list.find((p) => p.id === 1)).toBeDefined();
	});

	it('renumbers from 100 in steps of 10, keeping the order', () => {
		db.$client.exec('UPDATE Pictures SET Seq = 5 WHERE Id = 3');
		const list = admin.resequencePictures(db);
		expect(list.map((p) => [p.id, p.seq])).toEqual([
			[3, 100],
			[1, 110],
			[2, 120]
		]);
	});
});
