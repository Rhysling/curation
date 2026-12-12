/*
	"Newest first" preference, kept in a cookie so the server renders the visitor's order
	(the old SPA used localStorage "userSettings", which the server can't see).
*/

export const NEWEST_FIRST_COOKIE = 'newestFirst';

const ONE_YEAR = 60 * 60 * 24 * 365;

export const saveNewestFirst = (isNewestFirst: boolean): void => {
	document.cookie = `${NEWEST_FIRST_COOKIE}=${isNewestFirst ? '1' : '0'}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
};

/**
 * One-time carry-over of the old SPA's setting. Returns its value if it was found (and saves it
 * as the cookie), or null. Only called when no cookie exists yet.
 */
export const migrateLegacyNewestFirst = (): boolean | null => {
	try {
		const raw = localStorage.getItem('userSettings');
		if (!raw) return null;
		localStorage.removeItem('userSettings');
		const isNewestFirst = (JSON.parse(raw) as { isNewestFirst?: unknown })?.isNewestFirst === true;
		saveNewestFirst(isNewestFirst);
		return isNewestFirst;
	} catch {
		return null;
	}
};
