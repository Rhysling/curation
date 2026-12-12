import { getDb } from '#lib/server/db/index.ts';
import { getPublicPictures } from '#lib/server/pictures.ts';
import { NEWEST_FIRST_COOKIE } from '#lib/sort-pref.ts';
import type { PageServerLoad } from './$types';

// Doesn't read url.searchParams: kw / p / newest are client state, so changing them never reruns this.
export const load: PageServerLoad = ({ cookies }) => {
	const pref = cookies.get(NEWEST_FIRST_COOKIE);
	return {
		pictures: getPublicPictures(getDb()),
		/** null = no cookie yet (the page may carry over the old SPA's localStorage setting). */
		newestFirstPref: pref === undefined ? null : pref === '1'
	};
};
