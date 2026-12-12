import { defineConfig } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	webServer: {
		// Fresh seeded database, then the production server (adapter-node) as on Fly.
		command: 'node e2e/seed.ts && npm run build && node build',
		port: PORT,
		reuseExistingServer: false,
		timeout: 180_000,
		env: {
			PORT: String(PORT),
			// adapter-node assumes https without this (Fly uses PROTOCOL_HEADER instead), which fails CSRF origin checks.
			ORIGIN: `http://localhost:${PORT}`,
			DATA_DIR: 'e2e/.data',
			SESSION_SECRET: 'e2e-only-session-secret-0123456789abcdef'
		}
	},
	use: {
		baseURL: `http://localhost:${PORT}`,
		// Use the installed Chrome instead of downloading Playwright's browsers.
		channel: 'chrome'
	},
	// Admin tests change the shared seeded data, so they run last, one at a time.
	projects: [
		{ name: 'main', testIgnore: '**/admin.e2e.ts' },
		{ name: 'admin', testMatch: '**/admin.e2e.ts', dependencies: ['main'], fullyParallel: false, workers: 1 }
	]
});
