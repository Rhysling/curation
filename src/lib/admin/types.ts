import type { PublicPicture } from '#lib/pictures.ts';

/** A picture as the admin pages see it: every column. */
export type AdminPicture = PublicPicture & {
	isMissing: boolean;
	isDeleted: boolean;
	isRss: boolean;
};

/** A user as the admin pages see it: never the password hash. */
export type AdminUser = {
	id: number;
	email: string;
	fullName: string;
	isAdmin: boolean;
	hasPw: boolean;
	isDisabled: boolean;
	isDeleted: boolean;
};

export type AuditList = { missing: AdminPicture[]; orphans: string[] };

export type BackupFile = { name: string; size: number; isLive: boolean };

export const emptyPicture = (): AdminPicture => ({
	id: 0,
	fileName: '',
	seq: 999,
	ts: 0,
	title: null,
	description: null,
	keywords: [],
	link: null,
	isMissing: false,
	isDeleted: false,
	isRss: false
});

export const emptyUser = (): AdminUser => ({
	id: 0,
	email: '',
	fullName: '',
	isAdmin: false,
	hasPw: false,
	isDisabled: false,
	isDeleted: false
});
