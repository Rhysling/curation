import { eq, sql } from 'drizzle-orm';
import type { CurationDb } from './db/index.ts';
import { users, type UserRow } from './db/schema.ts';

/** Emails match case-insensitively, as in the .NET back end. */
export const findUserByEmail = (db: CurationDb, email: string): UserRow | undefined =>
	db
		.select()
		.from(users)
		.where(sql`lower(${users.email}) = lower(${email.trim()})`)
		.get();

export const findUserById = (db: CurationDb, id: number): UserRow | undefined =>
	db.select().from(users).where(eq(users.id, id)).get();

export const canSignIn = (u: UserRow): boolean => !u.isDisabled && !u.isDeleted && !!u.pwHash;

export const toSessionUser = (u: UserRow): App.SessionUser => ({
	id: u.id,
	email: u.email,
	fullName: u.fullName,
	isAdmin: u.isAdmin
});
