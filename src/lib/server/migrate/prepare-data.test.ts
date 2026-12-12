import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeDataDir } from '../admin/test-setup.ts';
import { prepareData, warmThumbs } from './prepare-data.ts';

const HASH = '$2a$13$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz01234';
const ADMIN = `INSERT INTO Users (Id, Email, PwHash, IsAdmin, HasPw) VALUES (1, 'a@x', '${HASH}', 1, 1);`;

let dir = '';
const make = (sql: string, files: string[] = []) => {
	dir = makeDataDir('curation-prepare-', sql);
	for (const f of files) writeFileSync(path.join(dir, 'pics', f), 'x');
	return dir;
};
const messages = (r: ReturnType<typeof prepareData>, level: 'error' | 'warning') =>
	r.findings.filter((f) => f.level === level).map((f) => f.message);

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('prepareData', () => {
	it('passes clean data, sets WAL and leaves a single file', () => {
		make(`${ADMIN} INSERT INTO Pictures (Id, FileName, Keywords) VALUES (1, 'a.png', '["x"]');`, ['a.png']);
		const r = prepareData(dir);
		expect(messages(r, 'error')).toEqual([]);
		expect(r.publicFiles).toEqual(['a.png']);
		expect(r.stats).toMatchObject({ pictures: 1, publicPictures: 1, users: 1 });
		expect(readdirSync(dir).filter((f) => f.startsWith('curation.db'))).toEqual(['curation.db']);
		// Header bytes 18-19 (file format read/write version) are 2 in WAL mode.
		expect([...readFileSync(path.join(dir, 'curation.db')).subarray(18, 20)]).toEqual([2, 2]);
	});

	it('reports case mismatches and missing files; --fix renames and flags them', () => {
		make(
			`${ADMIN} INSERT INTO Pictures (Id, FileName) VALUES (1, 'Cat.png'), (2, 'gone.jpg'), (3, 'b.gif');`,
			['cat.png', 'b.gif', 'extra.png', 'notes.txt']
		);
		const r = prepareData(dir);
		expect(messages(r, 'error')).toEqual([
			expect.stringMatching(/Picture 1 .*file on disk is cat\.png/),
			expect.stringMatching(/Picture 2 .*file not found/)
		]);
		expect(messages(r, 'warning')).toEqual([
			expect.stringMatching(/notes\.txt is not a servable/),
			expect.stringMatching(/extra\.png is not used/),
			expect.stringMatching(/traffic\.db not found/)
		]);

		const f = prepareData(dir, { fix: true });
		expect(f.fixed).toHaveLength(2);
		expect(messages(f, 'error')).toEqual([]);
		expect(existsSync(path.join(dir, 'pics', 'Cat.png'))).toBe(true);
		expect(f.publicFiles.sort()).toEqual(['Cat.png', 'b.gif']);
		expect(f.stats.missingPictures).toBe(1);
	});

	it('reports bad keywords, shared slugs and a missing admin', () => {
		make(
			`INSERT INTO Pictures (Id, FileName, Keywords) VALUES (1, 'a.png', 'oops'), (2, 'A.jpg', '[]'), (3, 'a.gif', '[]');
			 UPDATE Pictures SET IsDeleted = 1 WHERE Id = 3;`,
			['a.png', 'A.jpg', 'a.gif']
		);
		const errors = messages(prepareData(dir), 'error');
		expect(errors).toEqual([
			expect.stringMatching(/Picture 1 .*Keywords/),
			expect.stringMatching(/Pictures 1, 2 share the slug "a"/),
			expect.stringMatching(/No enabled admin/)
		]);
	});

	it('stops at a missing table', () => {
		make('DROP TABLE Users;');
		expect(messages(prepareData(dir), 'error')).toEqual(['curation.db has no Users table.']);
	});
});

describe('warmThumbs', () => {
	it('requests both widths of each picture and collects failures', async () => {
		const seen: string[] = [];
		const fakeFetch = (async (url: string) => {
			seen.push(url);
			return new Response('', { status: url.includes('/1200/b.png') ? 500 : 200 });
		}) as unknown as typeof fetch;
		const failures = await warmThumbs('https://example.test', ['a.png', 'b.png'], fakeFetch);
		expect(seen.sort()).toEqual([
			'https://example.test/thumbs/1200/a.png.webp',
			'https://example.test/thumbs/1200/b.png.webp',
			'https://example.test/thumbs/480/a.png.webp',
			'https://example.test/thumbs/480/b.png.webp'
		]);
		expect(failures).toEqual(['https://example.test/thumbs/1200/b.png.webp: 500']);
	});
});
