import { describe, expect, it } from 'vitest';
import {
	createSessionToken,
	isValidSessionToken,
	parseSessionToken,
	SESSION_SECONDS
} from './session-token.ts';

const SECRET = 'test-secret-test-secret-test-secret!!';
const HASH = '$2a$13$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234';
const NOW = 1_800_000_000;

const make = () => parseSessionToken(createSessionToken(SECRET, 7, HASH, NOW))!;

describe('session tokens', () => {
	it('round-trips a fresh token', () => {
		const t = make();
		expect(t.userId).toBe(7);
		expect(t.expiresAt).toBe(NOW + SESSION_SECONDS);
		expect(isValidSessionToken(SECRET, t, HASH, NOW + 60)).toBe(true);
	});

	it('expires', () => {
		expect(isValidSessionToken(SECRET, make(), HASH, NOW + SESSION_SECONDS)).toBe(false);
	});

	it('is invalidated by a password change', () => {
		expect(isValidSessionToken(SECRET, make(), HASH.replace('a', 'b'), NOW)).toBe(false);
	});

	it('rejects another secret', () => {
		expect(isValidSessionToken(SECRET + 'x', make(), HASH, NOW)).toBe(false);
	});

	it('rejects a tampered user id or expiry', () => {
		const t = make();
		expect(isValidSessionToken(SECRET, { ...t, userId: 1 }, HASH, NOW)).toBe(false);
		expect(isValidSessionToken(SECRET, { ...t, expiresAt: t.expiresAt + 1 }, HASH, NOW)).toBe(false);
	});

	it('parses only well-formed tokens', () => {
		expect(parseSessionToken(undefined)).toBeNull();
		expect(parseSessionToken('')).toBeNull();
		expect(parseSessionToken('7.123')).toBeNull();
		expect(parseSessionToken('x.123.' + 'a'.repeat(43))).toBeNull();
		expect(parseSessionToken('7.123.' + 'a'.repeat(43))).not.toBeNull();
	});
});
