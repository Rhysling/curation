import path from 'node:path';
import { IMAGE_EXTENSIONS } from '#lib/pictures.ts';

/*
	Picture file-name rule, kept free of app config so plain Node scripts
	(scripts/prepare-data.ts) can use it too.
*/

/** A bare image file name: no path parts, not hidden, allowed extension. */
export const isValidPicFileName = (fileName: string): boolean =>
	!!fileName &&
	!fileName.startsWith('.') &&
	!/[/\\\0]/.test(fileName) &&
	(IMAGE_EXTENSIONS as readonly string[]).includes(path.extname(fileName).toLowerCase());
