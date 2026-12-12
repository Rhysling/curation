import { defineEnvVars } from '@sveltejs/kit/env';

/** Server environment variables, imported from `$app/env/private`. */
export const variables = defineEnvVars({
	DATA_DIR: {
		description:
			'Root of persistent data (curation.db, traffic.db, pics/). Fly: /data (the volume). Dev default: ./data',
		schema: (value) => value || 'data'
	}
});
