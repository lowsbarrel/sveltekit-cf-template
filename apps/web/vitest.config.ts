import path from 'node:path';
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

const CLOSED_SOCKET = /Stream was cancelled|This socket has been closed/;

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.jsonc' },
			main: path.join(import.meta.dirname, 'tests/worker-stub.ts')
		})
	],
	test: {
		name: 'workers',
		include: ['src/**/*.spec.ts'],
		exclude: ['src/**/*.svelte.spec.ts'],
		setupFiles: ['./tests/isolate-db.ts'],
		fileParallelism: false,
		expect: { requireAssertions: true },
		onUnhandledError: (error) => !CLOSED_SOCKET.test(error.message)
	}
});
