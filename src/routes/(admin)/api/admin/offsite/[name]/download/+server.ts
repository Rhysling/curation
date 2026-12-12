import { error } from '@sveltejs/kit';
import { InputError } from '#lib/server/admin/http.ts';
import { readOffsiteBackup } from '#lib/server/offsite/offsite.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	let bytes: Uint8Array;
	try {
		bytes = await readOffsiteBackup(params.name);
	} catch (e) {
		if (e instanceof InputError) error(404, e.message);
		throw e;
	}
	return new Response(new Uint8Array(bytes), {
		headers: {
			'content-type': 'application/vnd.sqlite3',
			'content-disposition': `attachment; filename="${params.name}"`,
			'cache-control': 'no-store'
		}
	});
};
