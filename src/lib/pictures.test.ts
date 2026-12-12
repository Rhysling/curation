import { describe, expect, it } from 'vitest';
import { getSlug, orderBySeq, orderByTs, picUrl, thumbSrcset, thumbUrl } from './pictures.ts';

describe('getSlug', () => {
	it('strips only the last extension', () => {
		expect(getSlug('cuisine-popularity.png')).toBe('cuisine-popularity');
		expect(getSlug('a.b.jpg')).toBe('a.b');
	});

	it('gives "" for names without an extension or starting with a dot', () => {
		expect(getSlug('noext')).toBe('');
		expect(getSlug('.hidden')).toBe('');
	});
});

describe('image URLs', () => {
	it('encodes file names', () => {
		expect(picUrl('a b#1.png')).toBe('/pics/a%20b%231.png');
		expect(thumbUrl('a b.png', 480)).toBe('/thumbs/480/a%20b.png.webp');
	});

	it('builds a srcset of all thumbnail widths', () => {
		expect(thumbSrcset('x.jpg')).toBe('/thumbs/480/x.jpg.webp 480w, /thumbs/1200/x.jpg.webp 1200w');
	});
});

describe('ordering', () => {
	const list = [
		{ seq: 20, ts: 1 },
		{ seq: 10, ts: 3 },
		{ seq: 30, ts: 2 }
	];

	it('sorts by seq ascending and ts descending without mutating', () => {
		expect(orderBySeq(list).map((p) => p.seq)).toEqual([10, 20, 30]);
		expect(orderByTs(list).map((p) => p.ts)).toEqual([3, 2, 1]);
		expect(list[0].seq).toBe(20);
	});
});

describe('versioned image URLs', () => {
	it('adds ?v= only when a version is given', () => {
		expect(picUrl('x.png', 123)).toBe('/pics/x.png?v=123');
		expect(thumbUrl('x.png', 480, 0)).toBe('/thumbs/480/x.png.webp');
		expect(thumbSrcset('x.png', 5)).toBe('/thumbs/480/x.png.webp?v=5 480w, /thumbs/1200/x.png.webp?v=5 1200w');
	});
});
