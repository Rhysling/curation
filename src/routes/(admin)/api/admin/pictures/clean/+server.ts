import { getDb } from '#lib/server/db/index.ts';
import { adminJson } from '#lib/server/admin/http.ts';
import { cleanPictures } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = () => adminJson(() => cleanPictures(getDb()));
