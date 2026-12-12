/*
	Admin-only routes live in the src/routes/(admin)/ group — pages and API endpoints alike.
	hooks.server.ts checks every request against this, so a page, form action or +server
	endpoint placed in the group is protected without its own check.
*/

const ADMIN_GROUP = '/(admin)';

export const isAdminRoute = (routeId: string | null): boolean =>
	routeId === ADMIN_GROUP || (routeId?.startsWith(`${ADMIN_GROUP}/`) ?? false);
