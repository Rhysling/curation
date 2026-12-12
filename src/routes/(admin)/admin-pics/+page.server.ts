import { getAllPictures } from '#lib/server/admin/pictures.ts';
import { getDb } from '#lib/server/db/index.ts';
import { NEWEST_FIRST_COOKIE } from '#lib/sort-pref.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies }) => ({
	pictures: getAllPictures(getDb()),
	newestFirstPref: cookies.get(NEWEST_FIRST_COOKIE) === '1'
});
