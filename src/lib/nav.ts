export type NavRoute = {
	title: string;
	path: string;
	isAdmin?: boolean;
	/** Reachable by URL but not listed in the menu. */
	isHidden?: boolean;
};

/** Pages under Home, in menu order. */
export const navRoutes: NavRoute[] = [
	{ title: 'Curation', path: '/curation' },
	{ title: 'Curation-2', path: '/curation2', isAdmin: true },
	{ title: 'Admin Pictures', path: '/admin-pics', isAdmin: true },
	{ title: 'Admin', path: '/admin', isAdmin: true },
	{ title: 'Traffic', path: '/traffic', isAdmin: true },
	{ title: 'Testing', path: '/testing', isAdmin: true },
	{ title: 'Picture', path: '/picture', isHidden: true }
];

/** Routes shown in the menu for this visitor. */
export const getMenuRoutes = (isAdmin: boolean): NavRoute[] =>
	navRoutes.filter((r) => !r.isHidden && (isAdmin || !r.isAdmin));

/** Document title in the site's "Polson-<Page>" format. */
export const pageTitle = (title: string): string => `Polson-${title}`;
