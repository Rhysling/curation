import { error, text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Testing page: any signed-in user. */
export const GET: RequestHandler = ({ locals }) => {
	if (!locals.user) error(401, 'Sign in required');
	return text('This is a secured value.');
};
