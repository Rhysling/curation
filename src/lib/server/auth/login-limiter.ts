/*
	Limits failed sign-ins per email address (in memory; the app runs as one process).
	Keyed by email rather than IP so it works the same behind Fly's proxy and Cloudflare.
*/

export const MAX_FAILURES = 10;
export const WINDOW_MS = 15 * 60 * 1000;

type Entry = { failures: number; resetAt: number };

export class LoginLimiter {
	#entries = new Map<string, Entry>();

	#entry(email: string, now: number): Entry | undefined {
		const key = email.trim().toLowerCase();
		const e = this.#entries.get(key);
		if (e && e.resetAt <= now) {
			this.#entries.delete(key);
			return undefined;
		}
		return e;
	}

	isBlocked(email: string, now = Date.now()): boolean {
		return (this.#entry(email, now)?.failures ?? 0) >= MAX_FAILURES;
	}

	recordFailure(email: string, now = Date.now()): void {
		const e = this.#entry(email, now);
		if (e) e.failures += 1;
		else this.#entries.set(email.trim().toLowerCase(), { failures: 1, resetAt: now + WINDOW_MS });
	}

	recordSuccess(email: string): void {
		this.#entries.delete(email.trim().toLowerCase());
	}
}

export const loginLimiter = new LoginLimiter();
