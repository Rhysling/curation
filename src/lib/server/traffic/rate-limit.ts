/*
	Fixed-window limits for the anonymous collect endpoint: per client IP (60/min, as the old back
	end) plus a global cap, since the IP comes from a proxy header a direct caller could vary.
	In memory: one machine, and losing counts on restart is harmless.
*/

export class FixedWindowLimiter {
	private windowStart = 0;
	private counts = new Map<string, number>();
	private total = 0;

	constructor(
		private readonly perKey: number,
		private readonly global: number,
		private readonly windowMs = 60_000
	) {}

	/** Counts a request; false when it's over a limit. */
	take(key: string, now = Date.now()): boolean {
		if (now - this.windowStart >= this.windowMs) {
			this.windowStart = now;
			this.counts.clear();
			this.total = 0;
		}
		if (++this.total > this.global) return false;
		const n = (this.counts.get(key) ?? 0) + 1;
		this.counts.set(key, n);
		return n <= this.perKey;
	}
}
