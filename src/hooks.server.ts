import { error, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { getDb } from '#lib/server/db/index.ts';
import { getSessionUser } from '#lib/server/auth/session.ts';
import { isAdminRoute } from '#lib/server/auth/access.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = getSessionUser(event.cookies, getDb);

	if (isAdminRoute(event.route.id) && !event.locals.user?.isAdmin) {
		// Endpoints answer 403; pages send visitors Home, as the old SPA did.
		if (event.url.pathname.startsWith('/api/')) error(403, 'Admin only');
		redirect(303, '/');
	}

	return resolve(event);
};
