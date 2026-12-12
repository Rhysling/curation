import type { Cookies } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import type { CurationDb } from '../db/index.ts';
import type { UserRow } from '../db/schema.ts';
import { canSignIn, findUserById, toSessionUser } from '../users.ts';
import {
	createSessionToken,
	isValidSessionToken,
	parseSessionToken,
	SESSION_SECONDS
} from './session-token.ts';

export const SESSION_COOKIE = 'session';

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Sets the session cookie. SvelteKit adds `secure` except on http://localhost. */
export const startSession = (cookies: Cookies, user: UserRow): void => {
	cookies.set(SESSION_COOKIE, createSessionToken(SESSION_SECRET, user.id, user.pwHash, nowSeconds()), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: SESSION_SECONDS
	});
};

export const endSession = (cookies: Cookies): void => {
	cookies.delete(SESSION_COOKIE, { path: '/' });
};

/** The signed-in user, or null. Clears a cookie that is no longer valid. */
export const getSessionUser = (cookies: Cookies, getDb: () => CurationDb): App.SessionUser | null => {
	const raw = cookies.get(SESSION_COOKIE);
	if (!raw) return null;

	const parsed = parseSessionToken(raw);
	const user = parsed ? findUserById(getDb(), parsed.userId) : undefined;

	if (
		parsed &&
		user &&
		canSignIn(user) &&
		isValidSessionToken(SESSION_SECRET, parsed, user.pwHash, nowSeconds())
	)
		return toSessionUser(user);

	endSession(cookies);
	return null;
};
