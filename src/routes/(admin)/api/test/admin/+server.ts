import { text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Testing page: admins only (enforced for the whole (admin) group in hooks.server.ts). */
export const GET: RequestHandler = () => text('This is an admin value.');
