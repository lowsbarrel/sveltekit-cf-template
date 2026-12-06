import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		expect: { requireAssertions: true },
		onUnhandledError: (error) =>
			!/Stream was cancelled|This socket has been closed/.test(error.message),
		projects: [
			'./apps/web/vitest.config.ts',
			'./apps/web/vitest.browser.config.ts',
			{
				test: {
					name: 'node',
					environment: 'node',
					expect: { requireAssertions: true },
					include: ['packages/*/src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
					server: { deps: { inline: ['zod'] } }
				}
			}
		]
	}
});
