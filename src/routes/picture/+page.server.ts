import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { findPublicPictureBySlug } from '#lib/server/pictures.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const slug = url.searchParams.get('p') ?? '';
	const pic = findPublicPictureBySlug(getDb(), slug);
	if (!pic) error(404, 'Picture not found');
	return { pic, slug };
};
