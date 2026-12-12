import { INTERVALS, type TrafficInterval } from '#lib/traffic/types.ts';
import { InputError } from '../admin/http.ts';
import { isDimension } from './reports.ts';

/* Query parameters of the traffic report endpoints. Bad values are 400s (InputError). */

const intParam = (q: URLSearchParams, name: string): number | null => {
	const raw = q.get(name);
	if (raw === null || raw.trim() === '') return null;
	const n = Number(raw);
	return Number.isSafeInteger(n) ? n : null;
};

/** from / to (unix ms, to > from) and tzOffsetMin (minutes east of UTC, clamped to ±840). */
export const rangeParams = (q: URLSearchParams) => {
	const from = intParam(q, 'from');
	const to = intParam(q, 'to');
	if (from === null || to === null || to <= from) throw new InputError('Invalid range.');
	const tzOffsetMin = Math.max(-840, Math.min(840, intParam(q, 'tzOffsetMin') ?? 0));
	return { from, to, tzOffsetMin };
};

export const intervalParam = (q: URLSearchParams): TrafficInterval => {
	const v = q.get('interval');
	const interval = INTERVALS.find((i) => i === v);
	if (!interval) throw new InputError('Unknown interval.');
	return interval;
};

export const dimensionParam = (q: URLSearchParams) => {
	const d = q.get('dimension');
	if (!isDimension(d)) throw new InputError('Unknown dimension.');
	return d;
};

export const limitParam = (q: URLSearchParams): number => Math.max(1, Math.min(500, intParam(q, 'limit') ?? 50));
