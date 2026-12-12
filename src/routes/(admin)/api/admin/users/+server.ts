import { getDb } from '#lib/server/db/index.ts';
import { adminJson, readJson } from '#lib/server/admin/http.ts';
import { getAllUsers, parseUserInput, saveUser } from '#lib/server/admin/users.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => adminJson(() => getAllUsers(getDb()));

/** Saves a user (id 0 = new). Passwords are set separately. */
export const POST: RequestHandler = ({ request, locals }) =>
	adminJson(async () => saveUser(getDb(), parseUserInput(await readJson(request)), locals.user!.id));
