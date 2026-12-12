import { defineEnvVars } from '@sveltejs/kit/env';

/** Server environment variables, imported from `$app/env/private`. Dev values go in .env (gitignored). */
export const variables = defineEnvVars({
	DATA_DIR: {
		description:
			'Root of persistent data (curation.db, traffic.db, pics/). Fly: /data (the volume). Dev default: ./data',
		schema: (value) => value || 'data'
	},
	SESSION_SECRET: {
		description:
			'Key for signing session cookies, 32+ random characters. Fly: `fly secrets set`. Changing it signs everyone out.',
		schema: (value) => {
			if (!value || value.length < 32) throw new Error('SESSION_SECRET must be set to 32+ characters');
			return value;
		}
	}
});
