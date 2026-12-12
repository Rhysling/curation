import { describe, expect, it } from 'vitest';
import { getMenuRoutes, navRoutes, pageTitle } from './nav.ts';

describe('getMenuRoutes', () => {
	it('shows only public, non-hidden routes to visitors', () => {
		const paths = getMenuRoutes(false).map((r) => r.path);
		expect(paths).toEqual(['/curation']);
	});

	it('adds admin routes for admins but still hides hidden ones', () => {
		const paths = getMenuRoutes(true).map((r) => r.path);
		expect(paths).toContain('/admin');
		expect(paths).toContain('/traffic');
		expect(paths).not.toContain('/picture');
		expect(paths).toHaveLength(navRoutes.length - 1);
	});
});

describe('pageTitle', () => {
	it('prefixes the site name', () => {
		expect(pageTitle('Home')).toBe('Polson-Home');
	});
});
