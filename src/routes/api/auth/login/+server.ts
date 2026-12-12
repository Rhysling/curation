import { json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { burnPasswordCheck, verifyPassword } from '#lib/server/auth/password.ts';
import { startSession } from '#lib/server/auth/session.ts';
import { loginLimiter } from '#lib/server/auth/login-limiter.ts';
import { canSignIn, findUserByEmail, toSessionUser } from '#lib/server/users.ts';
import type { RequestHandler } from './$types';

const fail = (status: number, message: string) => json({ message }, { status });

/** POST { email, pw } → 200 { user } and a session cookie, or 401/429 { message }. */
export const POST: RequestHandler = async ({ request, cookies }) => {
	const body = (await request.json().catch(() => null)) as { email?: unknown; pw?: unknown } | null;
	const email = typeof body?.email === 'string' ? body.email.trim() : '';
	const pw = typeof body?.pw === 'string' ? body.pw : '';

	if (!email || !pw) return fail(400, 'Email and password are required.');
	if (loginLimiter.isBlocked(email)) return fail(429, 'Too many failed attempts. Try again later.');

	const user = findUserByEmail(getDb(), email);

	if (!user || !canSignIn(user)) {
		await burnPasswordCheck(pw);
		loginLimiter.recordFailure(email);
		return fail(401, 'Email or password incorrect.');
	}

	if (!(await verifyPassword(pw, user.pwHash))) {
		loginLimiter.recordFailure(email);
		return fail(401, 'Email or password incorrect.');
	}

	loginLimiter.recordSuccess(email);
	startSession(cookies, user);
	return json({ user: toSessionUser(user) });
};
