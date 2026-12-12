import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { emptyUser } from '#lib/admin/types.ts';
import { verifyPassword } from '../auth/password.ts';
import { openCurationDb, type CurationDb } from '../db/index.ts';
import { findUserById } from '../users.ts';
import { destroyUser, getAllUsers, parseUserInput, saveUser, setPassword } from './users.ts';

let dir = '';
let db: CurationDb;

beforeEach(() => {
	db?.$client.close();
	if (dir) rmSync(dir, { recursive: true, force: true });
	dir = mkdtempSync(path.join(tmpdir(), 'curation-admin-users-'));
	const file = path.join(dir, 'curation.db');
	const raw = new Database(file);
	raw.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
	raw.exec(`
		INSERT INTO Users (Id, Email, FullName, PwHash, IsAdmin, HasPw) VALUES (1, 'me@example.com', 'Me', '$2a$13$x', 1, 1);
		INSERT INTO Users (Id, Email, FullName, PwHash, HasPw) VALUES (2, 'other@example.com', 'Other', '', 1);
	`);
	raw.close();
	db = openCurationDb(file);
});

afterAll(() => {
	db.$client.close();
	rmSync(dir, { recursive: true, force: true });
});

const ME = 1;

describe('admin users', () => {
	it('lists users without hashes; hasPw comes from the hash', () => {
		const list = getAllUsers(db);
		expect(list.map((u) => [u.id, u.hasPw])).toEqual([
			[1, true],
			[2, false]
		]);
		expect(JSON.stringify(list)).not.toContain('$2a$');
	});

	it('adds and updates users, never touching the hash', () => {
		const added = saveUser(db, { ...emptyUser(), email: ' new@example.com ', fullName: 'New' }, ME);
		expect(added).toMatchObject({ email: 'new@example.com', hasPw: false });
		saveUser(db, { ...getAllUsers(db)[0], fullName: 'Renamed' }, ME);
		expect(findUserById(db, ME)).toMatchObject({ fullName: 'Renamed', pwHash: '$2a$13$x' });
	});

	it('validates and keeps emails unique (case-insensitively)', () => {
		expect(() => saveUser(db, { ...emptyUser(), email: 'bad', fullName: 'X' }, ME)).toThrow(/Email/);
		expect(() => saveUser(db, { ...emptyUser(), email: 'x@example.com', fullName: ' ' }, ME)).toThrow(/Full name/);
		expect(() => saveUser(db, { ...emptyUser(), email: 'OTHER@example.com', fullName: 'X' }, ME)).toThrow(/already/);
	});

	it("won't let admins lock themselves out", () => {
		const me = getAllUsers(db)[0];
		for (const change of [{ isAdmin: false }, { isDisabled: true }, { isDeleted: true }])
			expect(() => saveUser(db, { ...me, ...change }, ME)).toThrow(/own account/);
		expect(() => destroyUser(db, ME, ME)).toThrow(/own account/);
	});

	it('destroys other users', () => {
		destroyUser(db, 2, ME);
		expect(findUserById(db, 2)).toBeUndefined();
		expect(() => destroyUser(db, 2, ME)).toThrow(/not found/);
	});

	it('parses input, ignoring hasPw', () => {
		expect(parseUserInput({ id: 2, email: 'a@b.c', fullName: 'A', hasPw: true, isAdmin: true })).toMatchObject({
			hasPw: false,
			isAdmin: true
		});
	});

	it('sets a verifiable password', async () => {
		await expect(setPassword(db, 2, 'short')).rejects.toThrow(/at least/);
		const row = await setPassword(db, 2, 'new-password');
		expect(row.hasPw).toBe(true);
		expect(await verifyPassword('new-password', row.pwHash)).toBe(true);
	}, 20_000);
});
