export type NavRoute = {
	title: string;
	path: string;
	/** Name sent with traffic pageviews (as the old SPA named its pages). */
	page: string;
	isAdmin?: boolean;
	/** Reachable by URL but not listed in the menu. */
	isHidden?: boolean;
};

/** Pages under Home, in menu order. */
export const navRoutes: NavRoute[] = [
	{ title: 'Curation', path: '/curation', page: 'Curation' },
	{ title: 'Curation-2', path: '/curation2', page: 'Curation2', isAdmin: true },
	{ title: 'Admin Pictures', path: '/admin-pics', page: 'AdminPics', isAdmin: true },
	{ title: 'Admin', path: '/admin', page: 'Admin', isAdmin: true },
	{ title: 'Traffic', path: '/traffic', page: 'Traffic', isAdmin: true },
	{ title: 'Testing', path: '/testing', page: 'Testing', isAdmin: true },
	{ title: 'Picture', path: '/picture', page: 'Picture', isHidden: true }
];

/** The traffic page name for a path; undefined for unknown pages. */
export const pageName = (path: string): string | undefined =>
	path === '/' ? 'Home' : navRoutes.find((r) => r.path === path)?.page;

/** Routes shown in the menu for this visitor. */
export const getMenuRoutes = (isAdmin: boolean): NavRoute[] =>
	navRoutes.filter((r) => !r.isHidden && (isAdmin || !r.isAdmin));

/** Document title in the site's "Polson-<Page>" format. */
export const pageTitle = (title: string): string => `Polson-${title}`;
