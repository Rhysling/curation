import type { RequestHandler } from './$types';
import { endSession } from '#lib/server/auth/session.ts';

export const POST: RequestHandler = ({ cookies }) => {
	endSession(cookies);
	return new Response(null, { status: 204 });
};
