import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.ts';

// Produced by BCrypt.Net-Next 4.2.0 EnhancedHashPassword(pw, 13) — the .NET back end's exact call.
const dotnetVectors: [pw: string, hash: string][] = [
	['secret123', '$2a$13$3C.FTNysu5zzUcXL56mWzeKfOUuzvAEYH4QDj8sSi6e8xrRULVhsW'],
	[
		'a-much-longer-password-that-exceeds-seventy-two-bytes-of-input-for-bcrypt-testing!!',
		'$2a$13$dws4rSU.HR4vwm9blK0fieKCKRwp1cjRQBjOQYpGTwLwgbIfzJQHm'
	]
];

describe('verifyPassword', () => {
	it.each(dotnetVectors)('accepts the .NET hash of %s', async (pw, hash) => {
		expect(await verifyPassword(pw, hash)).toBe(true);
	});

	it.each(dotnetVectors)('rejects a wrong password for %s', async (pw, hash) => {
		expect(await verifyPassword(pw + 'x', hash)).toBe(false);
	});

	it('rejects empty and malformed hashes', async () => {
		expect(await verifyPassword('secret123', '')).toBe(false);
		expect(await verifyPassword('secret123', 'not-a-hash')).toBe(false);
	});
});

describe('hashPassword', () => {
	it('makes a cost-13 hash that verifies (and so stays .NET compatible)', async () => {
		const hash = await hashPassword('Pässwörd ü 🌲');
		expect(hash).toMatch(/^\$2[ab]\$13\$/);
		expect(await verifyPassword('Pässwörd ü 🌲', hash)).toBe(true);
		expect(await verifyPassword('Passwörd ü 🌲', hash)).toBe(false);
	});
});
