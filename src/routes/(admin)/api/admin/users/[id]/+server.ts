import { getDb } from '#lib/server/db/index.ts';
import { adminJson, idParam } from '#lib/server/admin/http.ts';
import { destroyUser } from '#lib/server/admin/users.ts';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = ({ params, locals }) =>
	adminJson(() => destroyUser(getDb(), idParam(params.id), locals.user!.id));
