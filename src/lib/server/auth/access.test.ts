import { describe, expect, it } from 'vitest';
import { isAdminRoute } from './access.ts';

describe('isAdminRoute', () => {
	it('matches the (admin) group and everything in it', () => {
		expect(isAdminRoute('/(admin)')).toBe(true);
		expect(isAdminRoute('/(admin)/testing')).toBe(true);
		expect(isAdminRoute('/(admin)/api/test/admin')).toBe(true);
	});

	it('does not match public routes, look-alikes or unmatched requests', () => {
		expect(isAdminRoute('/')).toBe(false);
		expect(isAdminRoute('/api/test/secured')).toBe(false);
		expect(isAdminRoute('/(admins)/x')).toBe(false);
		expect(isAdminRoute(null)).toBe(false);
	});
});
