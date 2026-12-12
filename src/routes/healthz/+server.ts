import { text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Fly.io health check. */
export const GET: RequestHandler = () =>
	text('ok', { headers: { 'cache-control': 'no-store' } });
