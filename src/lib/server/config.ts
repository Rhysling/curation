import path from 'node:path';
import { DATA_DIR } from '$app/env/private';

/** Root of all persistent data: curation.db, traffic.db and pics/. See src/env.ts. */
export const dataDir = (): string => path.resolve(DATA_DIR);

export const picsDir = (): string => path.join(dataDir(), 'pics');
