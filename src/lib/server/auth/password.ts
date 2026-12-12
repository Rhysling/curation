import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';

/*
	Compatible with BCrypt.Net-Next's EnhancedHashPassword / EnhancedVerify (the .NET back end):
	the password is SHA-384 hashed, base64-encoded, then bcrypt'd. The pre-hash also lifts bcrypt's
	72-byte input limit. Hashes made here still verify in the .NET back end and vice versa.
*/

const COST = 13;

const preHash = (pw: string): string => createHash('sha384').update(pw, 'utf8').digest('base64');

export const hashPassword = (pw: string): Promise<string> => bcrypt.hash(preHash(pw), COST);

export const verifyPassword = async (pw: string, hash: string): Promise<boolean> => {
	if (!hash) return false;
	try {
		return await bcrypt.compare(preHash(pw), hash);
	} catch {
		return false; // malformed hash
	}
};

// A valid cost-13 hash of a throwaway test value: lets a login for an unknown email take as long as a real check.
const DUMMY_HASH = '$2a$13$3C.FTNysu5zzUcXL56mWzeKfOUuzvAEYH4QDj8sSi6e8xrRULVhsW';

export const burnPasswordCheck = async (pw: string): Promise<void> => {
	await verifyPassword(pw, DUMMY_HASH);
};
