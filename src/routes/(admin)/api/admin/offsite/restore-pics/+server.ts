import { adminJson } from '#lib/server/admin/http.ts';
import { restoreMissingPicsFromOffsite } from '#lib/server/offsite/offsite.ts';
import type { RequestHandler } from './$types';

/** Downloads pictures that are in R2 but missing here (after losing the volume). */
export const POST: RequestHandler = () => adminJson(async () => ({ restored: await restoreMissingPicsFromOffsite() }));
