/*
	URLs kept from the .NET back end. Its routes ignored letter case, so src/hooks.ts matches
	these case-insensitively.
*/

/** The RSS feed; the old footer linked it, so subscribers use it. */
export const RSS_PATH = '/api/pictures/Rss';

/** Traffic beacons (POST, text/plain JSON body). */
export const COLLECT_PATH = '/api/Traffic/Collect';

export const LEGACY_PATHS = [RSS_PATH, COLLECT_PATH];
