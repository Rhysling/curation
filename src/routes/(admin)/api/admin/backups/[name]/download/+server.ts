import { error } from '@sveltejs/kit';
import { InputError } from '#lib/server/admin/http.ts';
import { readBackup } from '#lib/server/admin/backups.ts';
import type { RequestHandler } from './$types';

/** The live database (as a consistent snapshot) or a backup, as a download. */
export const GET: RequestHandler = async ({ params }) => {
	let bytes: Buffer;
	try {
		bytes = await readBackup(params.name);
	} catch (e) {
		if (e instanceof InputError) error(404, e.message);
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') error(404, 'Not found');
		throw e;
	}
	return new Response(new Uint8Array(bytes), {
		headers: {
			'content-type': 'application/vnd.sqlite3',
			'content-disposition': `attachment; filename="${params.name}"`,
			'content-length': String(bytes.length),
			'cache-control': 'no-store'
		}
	});
};
