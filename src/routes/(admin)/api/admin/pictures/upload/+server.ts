import { sanitizeFileName } from '#lib/admin/validation.ts';
import { getDb } from '#lib/server/db/index.ts';
import { adminJson, InputError } from '#lib/server/admin/http.ts';
import { parsePictureInput, uploadPicture } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

/** Multipart: `file` (the image) and `picture` (JSON fields). The file's own name, sanitized, becomes FileName. */
export const POST: RequestHandler = ({ request }) =>
	adminJson(async () => {
		const form = await request.formData().catch(() => null);
		const file = form?.get('file');
		const json = form?.get('picture');
		if (!(file instanceof File)) throw new InputError('No file was uploaded.');
		if (typeof json !== 'string') throw new InputError('Picture fields are missing.');

		let fields: unknown;
		try {
			fields = JSON.parse(json);
		} catch {
			throw new InputError('Picture fields are not valid JSON.');
		}
		if (!fields || typeof fields !== 'object') throw new InputError('Picture fields are not valid JSON.');

		const pic = parsePictureInput({ ...(fields as Record<string, unknown>), fileName: sanitizeFileName(file.name) });
		return uploadPicture(getDb(), pic, new Uint8Array(await file.arrayBuffer()));
	});
