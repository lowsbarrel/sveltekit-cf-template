import path from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [svelte()],
	resolve: {
		alias: {
			'$app/navigation': path.resolve(import.meta.dirname, 'tests/stubs/app-navigation.ts')
		}
	},
	test: {
		name: 'browser',
		include: ['src/**/*.svelte.spec.ts'],
		exclude: ['src/lib/server/**'],
		expect: { requireAssertions: true },
		browser: {
			enabled: true,
			provider: playwright(),
			locators: { exact: false },
			instances: [{ browser: 'chromium', headless: true }]
		}
	}
});
