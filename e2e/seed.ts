/*
	Creates a fresh test database for the Playwright run: e2e/.data/curation.db.
	Run by playwright.config.ts before the server starts. Node runs this .ts file directly.
*/
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3';
import { hashPassword } from '../src/lib/server/auth/password.ts';
import { testUsers } from './test-users.ts';

const dataDir = new URL('./.data/', import.meta.url);

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(new URL('./pics/', dataDir), { recursive: true });

const db = new Database(new URL('./curation.db', dataDir).pathname.replace(/^\/(\w:)/, '$1'));
db.exec(readFileSync(new URL('../src/lib/server/db/schema.sql', import.meta.url), 'utf8'));

const insert = db.prepare(
	'INSERT INTO Users (Email, FullName, PwHash, IsAdmin, HasPw, IsDisabled) VALUES (?, ?, ?, ?, 1, ?)'
);
for (const u of Object.values(testUsers)) {
	insert.run(u.email, u.fullName, await hashPassword(u.pw), u.isAdmin ? 1 : 0, u.isDisabled ? 1 : 0);
}
db.close();

console.log('Seeded e2e/.data/curation.db');
