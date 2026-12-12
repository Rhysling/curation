/*
	Creates a fresh test data folder for the Playwright run: e2e/.data/{curation.db, pics/}.
	Run by playwright.config.ts before the server starts. Node runs this .ts file directly.
*/
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { hashPassword } from '../src/lib/server/auth/password.ts';
import { testPictures, testUsers } from './test-data.ts';

const dataDir = fileURLToPath(new URL('./.data/', import.meta.url));
const picsDir = `${dataDir}pics/`;

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(picsDir, { recursive: true });

const db = new Database(`${dataDir}curation.db`);
db.exec(readFileSync(new URL('../src/lib/server/db/schema.sql', import.meta.url), 'utf8'));

const insertUser = db.prepare(
	'INSERT INTO Users (Email, FullName, PwHash, IsAdmin, HasPw, IsDisabled) VALUES (?, ?, ?, ?, 1, ?)'
);
for (const u of Object.values(testUsers)) {
	insertUser.run(u.email, u.fullName, await hashPassword(u.pw), u.isAdmin ? 1 : 0, u.isDisabled ? 1 : 0);
}

const insertPic = db.prepare(
	`INSERT INTO Pictures (FileName, Seq, Ts, Title, Description, Keywords, Link, IsMissing, IsDeleted, IsRss)
	 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
for (const p of testPictures) {
	insertPic.run(
		p.fileName,
		p.seq,
		p.ts,
		p.title ?? null,
		p.description ?? null,
		JSON.stringify(p.keywords ?? []),
		p.link ?? null,
		p.isMissing ? 1 : 0,
		p.isDeleted ? 1 : 0,
		p.isRss ? 1 : 0
	);
	if (p.size) {
		const [width, height] = p.size;
		const img = sharp({ create: { width, height, channels: 3, background: p.color ?? '#888' } });
		await (p.fileName.endsWith('.jpg') ? img.jpeg() : img.png()).toFile(picsDir + p.fileName);
	}
}
db.close();

console.log('Seeded e2e/.data');
