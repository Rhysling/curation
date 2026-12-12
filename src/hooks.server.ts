import { error, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { getDb } from '#lib/server/db/index.ts';
import { getSessionUser } from '#lib/server/auth/session.ts';
import { isAdminRoute } from '#lib/server/auth/access.ts';
import { startHousekeeping } from '#lib/server/traffic/housekeeping.ts';

/** Daily traffic clean-up (old salts, expired events). */
export const init: ServerInit = () => {
	if (!building) startHousekeeping();
};

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = getSessionUser(event.cookies, getDb);

	if (isAdminRoute(event.route.id) && !event.locals.user?.isAdmin) {
		// Endpoints answer 403; pages send visitors Home, as the old SPA did.
		if (event.url.pathname.startsWith('/api/')) error(403, 'Admin only');
		redirect(303, '/');
	}

	return resolve(event);
};
