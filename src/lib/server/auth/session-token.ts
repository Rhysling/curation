import { createHmac, timingSafeEqual } from 'node:crypto';

/*
	Session token stored in the httpOnly session cookie: "<userId>.<expiresAt>.<signature>".
	The signature is an HMAC over the id, expiry and the user's current password hash, so
	changing a password signs out that user's other sessions. No session table is needed;
	the user row is re-read on every request, so disabling, deleting or demoting a user
	takes effect immediately.
*/

export const SESSION_DAYS = 10;
export const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;

export type ParsedToken = { userId: number; expiresAt: number; signature: string };

const sign = (secret: string, userId: number, expiresAt: number, pwHash: string): string =>
	createHmac('sha256', secret).update(`${userId}.${expiresAt}.${pwHash}`).digest('base64url');

export const createSessionToken = (
	secret: string,
	userId: number,
	pwHash: string,
	nowSeconds: number
): string => {
	const expiresAt = nowSeconds + SESSION_SECONDS;
	return `${userId}.${expiresAt}.${sign(secret, userId, expiresAt, pwHash)}`;
};

/** Splits a token without checking it. Returns null if it is not well formed. */
export const parseSessionToken = (token: string | undefined): ParsedToken | null => {
	const m = /^(\d{1,10})\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(token ?? '');
	if (!m) return null;
	return { userId: Number(m[1]), expiresAt: Number(m[2]), signature: m[3] };
};

/** True if the token is unexpired and was signed for this user's current password hash. */
export const isValidSessionToken = (
	secret: string,
	parsed: ParsedToken,
	pwHash: string,
	nowSeconds: number
): boolean => {
	if (parsed.expiresAt <= nowSeconds) return false;
	const expected = Buffer.from(sign(secret, parsed.userId, parsed.expiresAt, pwHash));
	const actual = Buffer.from(parsed.signature);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
};
