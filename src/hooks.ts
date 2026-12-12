import type { Reroute } from '@sveltejs/kit/hooks';
import { LEGACY_PATHS } from '#lib/legacy-paths.ts';

/** The .NET back end's routes ignored letter case: route any casing of its kept URLs to the one endpoint. */
export const reroute: Reroute = ({ url }) => {
	const lower = url.pathname.toLowerCase();
	return LEGACY_PATHS.find((p) => p.toLowerCase() === lower);
};
