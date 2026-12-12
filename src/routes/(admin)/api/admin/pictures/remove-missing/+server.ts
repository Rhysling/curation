import { getDb } from '#lib/server/db/index.ts';
import { adminJson } from '#lib/server/admin/http.ts';
import { removeMissingPictures } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

/** Deletes the rows flagged missing (run Clean List first to flag them). */
export const POST: RequestHandler = () => adminJson(() => removeMissingPictures(getDb()));
