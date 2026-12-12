import { startSession } from '#lib/server/auth/session.ts';
import { getDb } from '#lib/server/db/index.ts';
import { adminJson, idParam, readJson, str } from '#lib/server/admin/http.ts';
import { setPassword, toAdminUser } from '#lib/server/admin/users.ts';
import type { RequestHandler } from './$types';

/** Sets a user's password. Their other sessions end; changing your own re-issues your cookie. */
export const POST: RequestHandler = ({ params, request, locals, cookies }) =>
	adminJson(async () => {
		const id = idParam(params.id);
		const row = await setPassword(getDb(), id, str((await readJson(request)).pw, 'Password'));
		if (id === locals.user!.id) startSession(cookies, row);
		return toAdminUser(row);
	});
