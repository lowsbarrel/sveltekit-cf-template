import cloudflare from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { templateKitOptions, templatePlugins } from '@template/ui/kit/vite.js';
import { defineConfig } from 'vite';
import { paraglideOptions } from './paraglide.config.js';

export default defineConfig({
	server: { watch: { ignored: ['**/.wrangler/**', '**/.vitest/**'] } },
	plugins: [
		...templatePlugins(paraglideOptions),
		sveltekit({
			adapter: cloudflare({
				config: 'wrangler.adapter.jsonc',
				platformProxy: { configPath: 'wrangler.jsonc' }
			}),
			...templateKitOptions()
		})
	]
});
