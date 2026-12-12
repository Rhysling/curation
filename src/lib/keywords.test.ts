import { describe, expect, it } from 'vitest';
import {
	filterByKeyword,
	getKeywordsAll,
	getKeywordsList,
	getKeywordsSummary,
	getSuggestions
} from './keywords.ts';

const pic = (fileName: string, title: string | null, keywords: string[]) => ({ fileName, title, keywords });

const pics = [
	pic('cuisine-popularity.png', "Cuisine's [Popularity]!", ['Food ', 'charts']),
	pic('can-i-lick-it.png', null, ['can', 'i', 'lick', 'it']),
	pic('memory-of-this-place.png', 'Memory & Place', ['tolkien'])
];

describe('getKeywordsAll', () => {
	it('combines keywords, file name parts and title words, lowercased and cleaned', () => {
		expect(getKeywordsAll(pics[0])).toEqual([
			'food',
			'charts',
			'cuisine',
			'popularity',
			'cuisines',
			'popularity'
		]);
	});

	it('drops "&" and empty words', () => {
		expect(getKeywordsAll(pics[2])).not.toContain('&');
		expect(getKeywordsAll(pic('a.png', '  ', []))).toEqual(['a']);
	});
});

describe('filterByKeyword', () => {
	it('matches exactly and case-insensitively', () => {
		expect(filterByKeyword(pics, ' FOOD ')).toEqual([pics[0]]);
		expect(filterByKeyword(pics, 'cuisin')).toEqual([]);
	});

	it('returns everything for an empty keyword', () => {
		expect(filterByKeyword(pics, '')).toBe(pics);
	});
});

describe('getSuggestions', () => {
	const list = getKeywordsList(pics);

	it('lists prefix matches before substring matches', () => {
		expect(getSuggestions(list, 'P')).toEqual(['place', 'popularity']);
		expect(getSuggestions(list, 'i')).toEqual(['i', 'it', 'cuisine', 'cuisines', 'lick', 'popularity', 'this', 'tolkien']);
	});

	it('hides suggestions when the input is already an exact single match', () => {
		expect(getSuggestions(list, 'tolkien')).toEqual([]);
		expect(getSuggestions(list, '   ')).toEqual([]);
	});
});

describe('getKeywordsSummary', () => {
	it('counts where each keyword comes from', () => {
		const popularity = getKeywordsSummary(pics).find((k) => k.keyword === 'popularity')!;
		expect(popularity).toEqual({
			keyword: 'popularity',
			fileNameCount: 1,
			titleCount: 1,
			kwMatchCount: 0,
			anyCount: 1
		});
	});
});
