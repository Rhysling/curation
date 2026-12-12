import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/*
	Drizzle mapping of the existing curation.db tables, inherited from the .NET back end.
	Column names are the original PascalCase ones; there are no Drizzle migrations.
	schema.sql has the matching DDL for creating an empty database (tests, new installs).
	Booleans are INTEGER 0/1.
*/

export const pictures = sqliteTable('Pictures', {
	id: integer('Id').primaryKey(),
	fileName: text('FileName').notNull().default(''),
	seq: integer('Seq').notNull().default(0),
	/** Unix timestamp (seconds), set on upload. Drives RSS order and "newest first". */
	ts: integer('Ts').notNull().default(0),
	title: text('Title'),
	description: text('Description'),
	keywords: text('Keywords', { mode: 'json' }).$type<string[]>().notNull(),
	link: text('Link'),
	isMissing: integer('IsMissing', { mode: 'boolean' }).notNull().default(false),
	isDeleted: integer('IsDeleted', { mode: 'boolean' }).notNull().default(false),
	isRss: integer('IsRss', { mode: 'boolean' }).default(false)
});

export const users = sqliteTable('Users', {
	id: integer('Id').primaryKey(),
	email: text('Email').notNull().default(''),
	fullName: text('FullName').notNull().default(''),
	pwHash: text('PwHash').notNull().default(''),
	/** Legacy: the .NET back end stored each user's latest JWT here. Unused by this app. */
	token: text('Token').notNull().default(''),
	isAdmin: integer('IsAdmin', { mode: 'boolean' }).notNull().default(false),
	hasPw: integer('HasPw', { mode: 'boolean' }).notNull().default(false),
	isDisabled: integer('IsDisabled', { mode: 'boolean' }).notNull().default(false),
	isDeleted: integer('IsDeleted', { mode: 'boolean' }).notNull().default(false)
});

export type PictureRow = typeof pictures.$inferSelect;
export type UserRow = typeof users.$inferSelect;
