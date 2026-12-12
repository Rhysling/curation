import type { Reroute } from '@sveltejs/kit/hooks';
import { RSS_PATH } from '#lib/rss-path.ts';

/**
 * The .NET back end's routes ignored letter case, and the old footer linked /api/Pictures/Rss,
 * so feed subscribers may use any casing. Route them all to the one RSS endpoint.
 */
export const reroute: Reroute = ({ url }) => {
	if (url.pathname.toLowerCase() === RSS_PATH.toLowerCase()) return RSS_PATH;
};
