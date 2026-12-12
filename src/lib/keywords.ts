import { getSlug } from './pictures.ts';

/*
	Keyword search. A picture matches a keyword if it appears in its keywords, its file name
	(split on "-") or its title words. Everything is lowercase, so lowercase user input first.
*/

type KeywordSource = { fileName: string; title: string | null; keywords: string[] };

const IGNORED = new Set(['&', '-', '--', '_', '%', '']);

const fromFileName = (fileName: string): string[] => getSlug(fileName.toLowerCase()).split('-');

const fromTitle = (title: string | null): string[] =>
	(title ?? '')
		.toLowerCase()
		.replace(/[[\]~.,!#'*?]/g, '')
		.split(/\s+/);

const fromKeywords = (keywords: string[]): string[] => keywords.map((kw) => kw.trim().toLowerCase());

const clean = (list: string[]): string[] => list.filter((kw) => !IGNORED.has(kw));

/** Every keyword a picture can be found by (may contain duplicates). */
export const getKeywordsAll = (pic: KeywordSource): string[] =>
	clean([...fromKeywords(pic.keywords), ...fromFileName(pic.fileName), ...fromTitle(pic.title)]);

/** Sorted unique keywords across pictures, for autocomplete. */
export const getKeywordsList = (pics: KeywordSource[]): string[] =>
	[...new Set(pics.flatMap(getKeywordsAll))].sort((a, b) => a.localeCompare(b));

export const normalizeKeyword = (kw: string): string => kw.trim().toLowerCase();

export const filterByKeyword = <T extends KeywordSource>(pics: T[], keyword: string): T[] => {
	const kw = normalizeKeyword(keyword);
	return kw ? pics.filter((p) => getKeywordsAll(p).includes(kw)) : pics;
};

export const MAX_SUGGESTIONS = 9;

/** Autocomplete: prefix matches first, then substring matches; nothing when the input is an exact match. */
export const getSuggestions = (keywordsList: string[], input: string): string[] => {
	const term = normalizeKeyword(input);
	if (!term) return [];
	const starts = keywordsList.filter((kw) => kw.startsWith(term));
	const contains = keywordsList.filter((kw) => !kw.startsWith(term) && kw.includes(term));
	const list = [...starts, ...contains].slice(0, MAX_SUGGESTIONS);
	return list.length === 1 && list[0] === term ? [] : list;
};

// ---- Admin keyword summary ----

export type KeywordSummary = {
	keyword: string;
	fileNameCount: number;
	titleCount: number;
	kwMatchCount: number;
	anyCount: number;
};

export const getKeywordsSummary = (pics: KeywordSource[]): KeywordSummary[] => {
	const sets = pics.map((p) => ({
		file: new Set(clean(fromFileName(p.fileName))),
		title: new Set(clean(fromTitle(p.title))),
		kw: new Set(clean(fromKeywords(p.keywords)))
	}));
	return getKeywordsList(pics).map((keyword) => ({
		keyword,
		fileNameCount: sets.filter((s) => s.file.has(keyword)).length,
		titleCount: sets.filter((s) => s.title.has(keyword)).length,
		kwMatchCount: sets.filter((s) => s.kw.has(keyword)).length,
		anyCount: sets.filter((s) => s.file.has(keyword) || s.title.has(keyword) || s.kw.has(keyword)).length
	}));
};
