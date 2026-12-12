import { getDb } from '#lib/server/db/index.ts';
import { adminJson, readJson } from '#lib/server/admin/http.ts';
import { getAllPictures, parsePictureInput, savePicture } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => adminJson(() => getAllPictures(getDb()));

/** Saves a picture's fields (id 0 = new); a changed file name renames the file. */
export const POST: RequestHandler = ({ request }) =>
	adminJson(async () => savePicture(getDb(), parsePictureInput(await readJson(request))));
