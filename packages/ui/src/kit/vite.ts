import { execSync } from 'node:child_process';
import { paraglideVitePlugin, type CompilerOptions } from '@inlang/paraglide-js';
import type { Config } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';

function resolveVersion(): string {
	const sha =
		process.env['WORKERS_CI_COMMIT_SHA'] ??
		process.env['CF_PAGES_COMMIT_SHA'] ??
		process.env['GITHUB_SHA'];
	if (sha) return sha.slice(0, 8);
	try {
		return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
			.toString()
			.trim();
	} catch {
		return `dev-${Date.now()}`;
	}
}

export function templatePlugins(options: Pick<CompilerOptions, 'strategy'>) {
	return [
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			...options
		}),
		tailwindcss()
	];
}

export function templateKitOptions() {
	return {
		compilerOptions: {
			runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
		},
		version: { name: resolveVersion(), pollInterval: 60_000 }
	} satisfies Config;
}
