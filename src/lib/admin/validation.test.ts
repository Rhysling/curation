import { describe, expect, it } from 'vitest';
import {
	cleanKeywords,
	isSlugTaken,
	normalizeLink,
	sanitizeFileName,
	validateEmail,
	validateFileName,
	validateLink,
	validatePassword
} from './validation.ts';

describe('file names', () => {
	it('accepts plain image names', () => {
		expect(validateFileName('green-man_2.JPG')).toBeNull();
	});

	it('rejects bad characters, extensions and empty names', () => {
		expect(validateFileName('')).toMatch(/required/);
		expect(validateFileName('a b.png')).toMatch(/letters/);
		expect(validateFileName('../x.png')).toMatch(/letters/);
		expect(validateFileName('x.svg')).toMatch(/end in/);
		expect(validateFileName('.png')).toMatch(/name before/);
	});

	it('sanitizes uploads like the old app', () => {
		expect(sanitizeFileName('My Pic (1).png')).toBe('My-Pic--1-.png');
	});

	it('finds slug clashes case-insensitively, ignoring the picture itself and blank names', () => {
		const pics = [
			{ id: 1, fileName: 'Cuisine.png' },
			{ id: 2, fileName: '' }
		];
		expect(isSlugTaken(pics, 'cuisine.jpg', 3)).toBe(true);
		expect(isSlugTaken(pics, 'cuisine.jpg', 1)).toBe(false);
		expect(isSlugTaken(pics, 'cuisine-popularity.png', 3)).toBe(false);
	});
});

describe('links and keywords', () => {
	it('normalizes links', () => {
		expect(normalizeLink('  x.com/a ')).toBe('https://x.com/a');
		expect(normalizeLink('http://x.com')).toBe('http://x.com');
		expect(normalizeLink('  ')).toBeNull();
		expect(validateLink('x.com')).toBeNull();
		expect(validateLink('ftp://x.com')).toMatch(/web address/);
		expect(validateLink('not a link')).toMatch(/web address/);
	});

	it('cleans keywords', () => {
		expect(cleanKeywords([' Food ', '', 'CHARTS', ' '])).toEqual(['food', 'charts']);
	});
});

describe('users', () => {
	it('checks emails and passwords', () => {
		expect(validateEmail('a@b.travel')).toBeNull();
		expect(validateEmail('a@b')).not.toBeNull();
		expect(validatePassword('123456')).toBeNull();
		expect(validatePassword('12345')).toMatch(/at least 6/);
		expect(validatePassword(' 123456')).toMatch(/space/);
	});
});
