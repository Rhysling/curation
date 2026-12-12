import { getSlug, IMAGE_EXTENSIONS } from '#lib/pictures.ts';

/*
	Validation shared by the admin UI (instant feedback) and the server (authoritative).
	Each validate* returns an error message, or null when valid.
*/

// ---- Pictures ----

const BAD_FILE_CHARS = /[^A-Za-z0-9_.-]/;

export const validateFileName = (fileName: string): string | null => {
	if (!fileName) return 'File name is required.';
	if (BAD_FILE_CHARS.test(fileName)) return 'File name may only use letters, digits, "-", "_" and ".".';
	if (!(IMAGE_EXTENSIONS as readonly string[]).some((ext) => fileName.toLowerCase().endsWith(ext)))
		return 'File name must end in .jpg, .jpeg, .png or .gif.';
	if (!getSlug(fileName)) return 'File name needs a name before the extension.';
	return null;
};

/** An uploaded file's name made safe the way the old app did: invalid characters become "-". */
export const sanitizeFileName = (name: string): string => name.replace(/[^A-Za-z0-9_.-]/g, '-');

/** Slugs must be unique (case-insensitively), or a ?p= link could match two pictures. */
export const isSlugTaken = (pics: { id: number; fileName: string }[], fileName: string, exceptId: number): boolean => {
	const slug = getSlug(fileName).toLowerCase();
	return pics.some((p) => p.id !== exceptId && p.fileName && getSlug(p.fileName).toLowerCase() === slug);
};

/** Valid when empty, or an http(s) address with a host and no spaces (after normalizeLink). */
export const validateLink = (link: string | null): string | null => {
	const l = normalizeLink(link);
	if (!l) return null;
	const url = /\s/.test(l) ? null : URL.parse(l);
	return url && /^https?:$/.test(url.protocol) && url.hostname ? null : 'Link must be a web address.';
};

/** Trims and adds https:// when no scheme was typed. Empty → null. */
export const normalizeLink = (link: string | null): string | null => {
	const l = link?.trim();
	if (!l) return null;
	return /^[a-z][a-z0-9+.-]*:\/\//i.test(l) ? l : `https://${l}`;
};

export const cleanKeywords = (keywords: string[]): string[] =>
	keywords.map((kw) => kw.trim().toLowerCase()).filter((kw) => kw.length > 0);

export const emptyToNull = (s: string | null | undefined): string | null => (s?.trim() ? s.trim() : null);

// ---- Users ----

export const validateEmail = (email: string): string | null =>
	/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? null : "Email address doesn't look right.";

export const validateFullName = (name: string): string | null => (name.trim() ? null : 'Full name is required.');

export const MIN_PASSWORD = 6;

export const validatePassword = (pw: string): string | null => {
	if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
	if (pw !== pw.trim()) return 'Password cannot start or end with a space.';
	return null;
};
