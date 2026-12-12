import { getDb } from '#lib/server/db/index.ts';
import { adminJson, idParam, InputError } from '#lib/server/admin/http.ts';
import { destroyPicture, getPicture } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
	adminJson(() => {
		const pic = getPicture(getDb(), idParam(params.id));
		if (!pic) throw new InputError('Picture not found.');
		return pic;
	});

/** Destroys the row, and the file if no other picture uses it. */
export const DELETE: RequestHandler = ({ params }) => adminJson(() => destroyPicture(getDb(), idParam(params.id)));
