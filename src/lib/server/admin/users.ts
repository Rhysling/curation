import { eq, sql } from 'drizzle-orm';
import type { AdminUser } from '#lib/admin/types.ts';
import { validateEmail, validateFullName, validatePassword } from '#lib/admin/validation.ts';
import { hashPassword } from '../auth/password.ts';
import type { CurationDb } from '../db/index.ts';
import { users, type UserRow } from '../db/schema.ts';
import { bool, InputError, int, str } from './http.ts';

/*
	User administration (ported from the .NET UsersController). Admins can't lock themselves
	out: no disabling, deleting, demoting or destroying their own account.
	Passwords change only through setPassword; saving a user never touches the hash.
*/

export const toAdminUser = (u: UserRow): AdminUser => ({
	id: u.id,
	email: u.email,
	fullName: u.fullName,
	isAdmin: u.isAdmin,
	// From the hash itself: the old HasPw column isn't always in step.
	hasPw: !!u.pwHash,
	isDisabled: u.isDisabled,
	isDeleted: u.isDeleted
});

export const getAllUsers = (db: CurationDb): AdminUser[] =>
	db.select().from(users).orderBy(users.id).all().map(toAdminUser);

export const parseUserInput = (b: Record<string, unknown>): AdminUser => ({
	id: b.id === undefined ? 0 : int(b.id, 'Id'),
	email: str(b.email, 'Email').trim(),
	fullName: str(b.fullName, 'Full name').trim(),
	isAdmin: bool(b.isAdmin),
	hasPw: false,
	isDisabled: bool(b.isDisabled),
	isDeleted: bool(b.isDeleted)
});

export const saveUser = (db: CurationDb, input: AdminUser, currentUserId: number): AdminUser => {
	const u = { ...input, email: input.email.trim(), fullName: input.fullName.trim() };
	const error = validateFullName(u.fullName) ?? validateEmail(u.email);
	if (error) throw new InputError(error);

	const clash = db
		.select({ id: users.id })
		.from(users)
		.where(sql`lower(${users.email}) = lower(${u.email}) and ${users.id} <> ${u.id}`)
		.get();
	if (clash) throw new InputError('Another user already has that email.');

	if (u.id === currentUserId && (u.isDisabled || u.isDeleted || !u.isAdmin))
		throw new InputError("You can't disable, delete or remove admin from your own account.");

	const values = {
		email: u.email,
		fullName: u.fullName,
		isAdmin: u.isAdmin,
		isDisabled: u.isDisabled,
		isDeleted: u.isDeleted
	};
	const row = u.id
		? db.update(users).set(values).where(eq(users.id, u.id)).returning().get()
		: db.insert(users).values(values).returning().get();
	if (!row) throw new InputError('User not found.');
	return toAdminUser(row);
};

export const destroyUser = (db: CurationDb, id: number, currentUserId: number): void => {
	if (id === currentUserId) throw new InputError("You can't destroy your own account.");
	const res = db.delete(users).where(eq(users.id, id)).run();
	if (!res.changes) throw new InputError('User not found.');
};

/** Sets a password (BCrypt.Net-compatible hash). Returns the updated row. */
export const setPassword = async (db: CurationDb, id: number, pw: string): Promise<UserRow> => {
	const error = validatePassword(pw);
	if (error) throw new InputError(error);
	const pwHash = await hashPassword(pw);
	const row = db.update(users).set({ pwHash, hasPw: true }).where(eq(users.id, id)).returning().get();
	if (!row) throw new InputError('User not found.');
	return row;
};
