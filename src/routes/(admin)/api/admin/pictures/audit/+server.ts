import { getDb } from '#lib/server/db/index.ts';
import { adminJson } from '#lib/server/admin/http.ts';
import { auditPictures } from '#lib/server/admin/pictures.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => adminJson(() => auditPictures(getDb()));
