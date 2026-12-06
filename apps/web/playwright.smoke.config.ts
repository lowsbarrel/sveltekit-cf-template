import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'smoke',
	projects: [{ name: 'smoke', use: { ...devices['Desktop Chrome'] } }],
	use: {
		baseURL: process.env['TEST_PAGE_URL'] ?? process.env['SMOKE_URL'] ?? 'http://localhost:8787'
	},
	forbidOnly: Boolean(process.env['CI']),
	retries: process.env['CI'] ? 2 : 0
});
