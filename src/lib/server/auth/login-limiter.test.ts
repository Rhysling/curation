import { describe, expect, it } from 'vitest';
import { LoginLimiter, MAX_FAILURES, WINDOW_MS } from './login-limiter.ts';

describe('LoginLimiter', () => {
	const fail = (l: LoginLimiter, email: string, times: number, now: number) => {
		for (let i = 0; i < times; i++) l.recordFailure(email, now);
	};

	it(`blocks after ${MAX_FAILURES} failures, ignoring case and spaces`, () => {
		const l = new LoginLimiter();
		fail(l, 'A@x.com', MAX_FAILURES - 1, 0);
		expect(l.isBlocked('a@x.com', 0)).toBe(false);
		l.recordFailure(' a@X.com ', 0);
		expect(l.isBlocked('a@x.com', 0)).toBe(true);
		expect(l.isBlocked('b@x.com', 0)).toBe(false);
	});

	it('unblocks when the window passes', () => {
		const l = new LoginLimiter();
		fail(l, 'a@x.com', MAX_FAILURES, 0);
		expect(l.isBlocked('a@x.com', WINDOW_MS - 1)).toBe(true);
		expect(l.isBlocked('a@x.com', WINDOW_MS)).toBe(false);
	});

	it('clears on success', () => {
		const l = new LoginLimiter();
		fail(l, 'a@x.com', MAX_FAILURES, 0);
		l.recordSuccess('a@x.com');
		expect(l.isBlocked('a@x.com', 0)).toBe(false);
	});
});
