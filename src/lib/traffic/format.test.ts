import { describe, expect, it } from 'vitest';
import { computeRange, fmtDuration, fmtPct, fmtRatio, intervalFor } from './format.ts';

describe('traffic formats', () => {
	it('formats durations, percentages and ratios', () => {
		expect([0, 42_000, 125_000, 3_725_000].map(fmtDuration)).toEqual(['0s', '42s', '2m 5s', '1h 2m']);
		expect(fmtDuration(undefined)).toBe('–');
		expect(fmtPct(0.456)).toBe('46%');
		expect(fmtRatio(5, 2)).toBe('2.5');
		expect(fmtRatio(5, 0)).toBe('–');
	});

	it('aligns ranges to local boundaries and picks the interval', () => {
		const now = new Date(2026, 11, 11, 15, 37, 12);
		const at = (key: Parameters<typeof computeRange>[0]) => new Date(computeRange(key, now).from);
		expect(at('24h')).toEqual(new Date(2026, 11, 10, 16, 0, 0));
		expect(at('7d')).toEqual(new Date(2026, 11, 5));
		expect(at('12m')).toEqual(new Date(2026, 0, 1));
		expect(computeRange('30d', now)).toMatchObject({ to: now.getTime(), tzOffsetMin: -now.getTimezoneOffset() });
		expect(['24h', '7d', '12m'].map((k) => intervalFor(k as never))).toEqual(['hour', 'day', 'month']);
	});
});
