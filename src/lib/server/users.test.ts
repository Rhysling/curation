import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openCurationDb, type CurationDb } from './db/index.ts';
import { canSignIn, findUserByEmail, findUserById, toSessionUser } from './users.ts';

let dir: string;
let db: CurationDb;

beforeAll(() => {
	dir = mkdtempSync(path.join(tmpdir(), 'curation-users-'));
	const file = path.join(dir, 'curation.db');
	const raw = new Database(file);
	raw.exec(readFileSync(new URL('./db/schema.sql', import.meta.url), 'utf8'));
	raw.exec(`
		INSERT INTO Users (Id, Email, FullName, PwHash, IsAdmin, HasPw) VALUES (1, 'Admin@Example.com', 'Ada Admin', '$2a$13$x', 1, 1);
		INSERT INTO Users (Id, Email, FullName, PwHash, IsDisabled) VALUES (2, 'off@example.com', 'Off', '$2a$13$y', 1);
		INSERT INTO Users (Id, Email, FullName, PwHash) VALUES (3, 'nopw@example.com', 'No Pw', '');
	`);
	raw.close();
	db = openCurationDb(file);
});

afterAll(() => {
	db.$client.close();
	rmSync(dir, { recursive: true, force: true });
});

describe('users', () => {
	it('finds by email case-insensitively, ignoring surrounding spaces', () => {
		expect(findUserByEmail(db, ' admin@EXAMPLE.com ')?.id).toBe(1);
		expect(findUserByEmail(db, 'nobody@example.com')).toBeUndefined();
	});

	it('maps integer flags to booleans', () => {
		const u = findUserById(db, 1)!;
		expect(u.isAdmin).toBe(true);
		expect(u.isDisabled).toBe(false);
	});

	it('only lets active users with a password sign in', () => {
		expect(canSignIn(findUserById(db, 1)!)).toBe(true);
		expect(canSignIn(findUserById(db, 2)!)).toBe(false);
		expect(canSignIn(findUserById(db, 3)!)).toBe(false);
	});

	it('never exposes the password hash in the session user', () => {
		expect(toSessionUser(findUserById(db, 1)!)).toEqual({
			id: 1,
			email: 'Admin@Example.com',
			fullName: 'Ada Admin',
			isAdmin: true
		});
	});
});
