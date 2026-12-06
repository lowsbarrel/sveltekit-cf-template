import type { Ctx } from './lib/context';
import type { Files } from './lib/files';
import { allowList, type Violation } from './lib/report';

export const workspaces = (files: Files) =>
	files.list.flatMap((p) => {
		const ws = /^((?:packages|apps)\/[^/]+)\/package\.json$/.exec(p)?.[1];
		return ws ? [ws] : [];
	});

const eachSrc = (files: Files, ...suffixes: string[]) =>
	workspaces(files).flatMap((ws) => files.under(`${ws}/src`, ...suffixes));

const whole = (file: string, msg: string): Violation => ({ file, line: 0, msg });

const DB = 'apps/web/src/lib/server/db';
const ISOLATE_DB = 'apps/web/tests/isolate-db.ts';

export function isolateDbRule({ files }: Ctx): Violation[] {
	const tables = new Set(
		files.list
			.filter(
				(p) => p === `${DB}/schema.ts` || (p.startsWith(`${DB}/schema/`) && p.endsWith('.ts'))
			)
			.flatMap((p) =>
				[...files.read(p).matchAll(/pgTable\(\s*['"]([a-z_]+)['"]/g)].map(([, t = '']) => t)
			)
	);
	const list = files.has(ISOLATE_DB) ? files.read(ISOLATE_DB) : '';
	return [...tables]
		.filter((table) => !new RegExp(`["'\`]${table}["'\`]`).test(list))
		.map((table) =>
			whole(
				ISOLATE_DB,
				`table "${table}" is missing from the TRUNCATE list (it leaks rows between tests)`
			)
		);
}

export function lockfileRule({ files }: Ctx): Violation[] {
	return files.has('bun.lock') && !/^\s*"lockfileVersion": 1,/m.test(files.read('bun.lock'))
		? [whole('bun.lock', 'lockfileVersion must stay 1 - Dependabot cannot read 2 yet')]
		: [];
}

export function sMaxageRule({ files }: Ctx): Violation[] {
	return files
		.under('apps/web/src/routes/app', '.ts', '.svelte')
		.filter((p) => files.read(p).includes('s-maxage'))
		.map((p) =>
			whole(p, 'authenticated route sets s-maxage - never cache behind the auth boundary')
		);
}

export function jsonLdRule({ files }: Ctx): Violation[] {
	return eachSrc(files, '.ts', '.svelte')
		.filter(
			(p) => files.read(p).includes('application/ld+json') && !files.read(p).includes('\\u003c')
		)
		.map((p) => whole(p, 'JSON-LD is serialized without escaping < as \\u003c'));
}

const HTML = allowList('scripts/repo-rules.ts', 'html', {
	'apps/web/src/lib/components/seo/Seo.svelte': 'ld+json script tag, payload escaped',
	'apps/web/src/routes/(marketing)/blog/[slug]/+page.svelte': 'markdown rendered at build time'
});

export function htmlRule({ files }: Ctx): Violation[] {
	return eachSrc(files, '.svelte')
		.filter((p) => /\{@html\b/.test(files.read(p)) && !HTML.has(p))
		.map((p) => whole(p, '{@html} outside the allow-list - sanitize the input or render text'));
}

export function barrelRule({ files }: Ctx): Violation[] {
	return eachSrc(files, '/index.ts', '/index.js').map((p) =>
		whole(p, 'barrel file - import the concrete module instead')
	);
}

export function selfFetchRule({ files }: Ctx): Violation[] {
	return workspaces(files)
		.filter((ws) => ws.startsWith('apps/'))
		.flatMap((app) =>
			files.under(
				`${app}/src/routes`,
				'/+page.server.ts',
				'/+layout.server.ts',
				'/+page.ts',
				'/+layout.ts'
			)
		)
		.filter((p) => /fetch\(\s*[`'"]\//.test(files.read(p)))
		.map((p) => whole(p, 'a load fetches its own endpoint - call the use case instead'));
}

const DASH = new RegExp('[\\u2013\\u2014]');

export function dashRule({ files }: Ctx): Violation[] {
	return [
		...eachSrc(files, '.ts', '.svelte', '.js', '.css', '.md', '.json'),
		...files.under('docs', '.md'),
		...files.under('scripts', '.ts'),
		...files.under('.agents', '.md'),
		...workspaces(files)
			.filter((ws) => ws.startsWith('apps/'))
			.flatMap((app) => files.under(`${app}/messages`, '.json')),
		...['AGENTS.md', 'README.md', 'README-IT.md', 'DESIGN.md'].filter((f) => files.has(f))
	]
		.filter((p) => !p.endsWith('worker-configuration.d.ts') && DASH.test(files.read(p)))
		.map((p) => whole(p, 'em/en dash - use a plain ASCII hyphen "-"'));
}

const stripStrings = (line: string) => line.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '');
const CONFIG_COMMENT = 'comment in config - config carries none';

const top = (files: Files, dir: string, test: RegExp) =>
	files.list.filter((p) => {
		const name = dir === '' ? p : p.startsWith(`${dir}/`) ? p.slice(dir.length + 1) : '/';
		return !name.includes('/') && test.test(name);
	});

export function configCommentsRule({ files }: Ctx): Violation[] {
	const lines = (p: string, comment: (line: string, i: number) => boolean) =>
		files
			.read(p)
			.split('\n')
			.flatMap((line, i) =>
				comment(stripStrings(line), i) ? [{ file: p, line: i + 1, msg: CONFIG_COMMENT }] : []
			);
	const hash = (line: string, i: number) =>
		!(i === 0 && line.startsWith('#!')) && /^\s*#|\s#(?!\{)/.test(line);
	const slash = (line: string) => /\/\/|\/\*/.test(line);
	const dirs = ['', ...workspaces(files)];
	return [
		...[
			...files.under('.github', '.yml', '.yaml', '.sh', 'CODEOWNERS'),
			...['.gitignore'].filter((f) => files.has(f)),
			...dirs.flatMap((ws) => top(files, ws, /\.(ya?ml|toml)$/))
		].flatMap((p) => lines(p, hash)),
		...dirs
			.flatMap((ws) => top(files, ws, /\.jsonc$|^tsconfig[\w.]*\.json$/))
			.flatMap((p) => lines(p, slash))
	];
}

export function configJsRule({ files }: Ctx): Violation[] {
	return ['', ...workspaces(files)]
		.flatMap((ws) => [
			...top(files, ws, /\.[cm]?js$/),
			...files.under(ws === '' ? 'scripts' : `${ws}/scripts`, '.js', '.cjs', '.mjs')
		])
		.map((p) => whole(p, 'JavaScript config or script - write it in TypeScript'));
}
