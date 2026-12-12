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
	},
	// Off-site backups to a Cloudflare R2 bucket (S3 API). All four set = on; none = off (dev, tests).
	R2_ACCOUNT_ID: {
		description: 'Cloudflare account ID that owns the backup bucket. Fly: `fly secrets set`.',
		schema: (value) => value ?? ''
	},
	R2_ACCESS_KEY_ID: {
		description: 'R2 API token access key ID (Object Read & Write on the backup bucket only).',
		schema: (value) => value ?? ''
	},
	R2_SECRET_ACCESS_KEY: {
		description: 'R2 API token secret access key.',
		schema: (value) => value ?? ''
	},
	R2_BUCKET: {
		description: 'R2 bucket for backups, e.g. polson-backups.',
		schema: (value) => value ?? ''
	}
});
