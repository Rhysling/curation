import { json } from '@sveltejs/kit';

/** A problem with the admin's request, shown to them as-is (HTTP 400). */
export class InputError extends Error {}

/** Runs an admin operation: its result as JSON, an InputError as 400 { message }. */
export const adminJson = async (fn: () => unknown): Promise<Response> => {
	try {
		const result = await fn();
		return result === undefined ? new Response(null, { status: 204 }) : json(result);
	} catch (e) {
		if (e instanceof InputError) return json({ message: e.message }, { status: 400 });
		throw e;
	}
};

export const readJson = async (request: Request): Promise<Record<string, unknown>> => {
	const body: unknown = await request.json().catch(() => null);
	if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InputError('Request body must be a JSON object.');
	return body as Record<string, unknown>;
};

// ---- Field readers: loose about absent values, strict about wrong types ----

export const str = (v: unknown, field: string): string => {
	if (v === undefined || v === null) return '';
	if (typeof v !== 'string') throw new InputError(`${field} must be text.`);
	return v;
};

export const int = (v: unknown, field: string): number => {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	if (typeof n !== 'number' || !Number.isInteger(n)) throw new InputError(`${field} must be a whole number.`);
	return n;
};

export const bool = (v: unknown): boolean => v === true;

export const strList = (v: unknown, field: string): string[] => {
	if (v === undefined || v === null) return [];
	if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new InputError(`${field} must be a list of text.`);
	return v as string[];
};

export const idParam = (raw: string): number => {
	const id = Number(raw);
	if (!Number.isInteger(id) || id <= 0) throw new InputError('Invalid id.');
	return id;
};
