import { describe, expect, it } from 'vitest';
import type { Rule } from './lib/context';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import {
	barrelRule,
	configCommentsRule,
	configJsRule,
	dashRule,
	htmlRule,
	isolateDbRule,
	jsonLdRule,
	lockfileRule,
	sMaxageRule,
	selfFetchRule
} from './repo-rules';

const WS = { 'apps/web/package.json': '{}', 'packages/ui/package.json': '{}' };

const run = (rule: Rule, files: Record<string, string>) =>
	rule(tempRepo({ ...WS, ...files })).map((v) => `${v.file}${v.line ? `:${v.line}` : ''} ${v.msg}`);

const SCHEMA = 'apps/web/src/lib/server/db/schema.ts';
const TABLE = "export const t = pgTable('widget', { id: text('id') });";
const BLOG = 'apps/web/src/routes/(marketing)/blog/[slug]/+page.svelte';

describe('repository rules', () => {
	it.each<[string, Rule, Record<string, string>, Record<string, string>]>([
		[
			'isolate-db',
			isolateDbRule,
			{ [SCHEMA]: TABLE, 'apps/web/tests/isolate-db.ts': '' },
			{ [SCHEMA]: TABLE, 'apps/web/tests/isolate-db.ts': "['widget']" }
		],
		[
			'lockfile',
			lockfileRule,
			{ 'bun.lock': '{\n  "lockfileVersion": 2,\n}' },
			{ 'bun.lock': '{\n  "lockfileVersion": 1,\n}' }
		],
		[
			's-maxage',
			sMaxageRule,
			{
				'apps/web/src/routes/app/+page.server.ts': "setHeaders({ 'cache-control': 's-maxage=60' });"
			},
			{ 'apps/web/src/routes/app/+page.server.ts': "setHeaders({ 'cache-control': 'private' });" }
		],
		[
			'json-ld',
			jsonLdRule,
			{ 'packages/ui/src/seo.ts': "const t = 'application/ld+json'; JSON.stringify(x);" },
			{
				'packages/ui/src/seo.ts':
					"const t = 'application/ld+json'; JSON.stringify(x).replace(/</g, '\\\\u003c');"
			}
		],
		[
			'html',
			htmlRule,
			{ 'apps/web/src/routes/+page.svelte': '{@html data.body}' },
			{ [BLOG]: '{@html data.post.html}' }
		],
		[
			'barrels',
			barrelRule,
			{ 'packages/ui/src/components/ui/index.ts': "export * from './a';" },
			{ 'packages/ui/src/components/ui/button.ts': 'export const a = 1;' }
		],
		[
			'self-fetch',
			selfFetchRule,
			{ 'apps/web/src/routes/+page.ts': "export const load = ({ fetch }) => fetch('/api/x');" },
			{ 'apps/web/src/routes/+page.ts': 'export const load = ({ fetch }) => fetch(url);' }
		],
		[
			'dashes',
			dashRule,
			{ 'packages/ui/src/a.ts': "export const a = 'x \u2014 y';", 'README-IT.md': 'a \u2013 b' },
			{ 'packages/ui/src/a.ts': "export const a = 'x - y';", 'README-IT.md': 'a - b' }
		],
		[
			'config comments',
			configCommentsRule,
			{ 'tsconfig.json': '{ // strict\n}', '.github/ci.yml': 'on: push # main' },
			{ 'tsconfig.json': '{ "a": "http://x" }', '.github/ci.yml': "on: 'push # main'" }
		],
		[
			'config js',
			configJsRule,
			{ 'apps/web/svelte.config.js': 'export default {};', 'scripts/x.mjs': '' },
			{ 'apps/web/vite.config.ts': 'export default {};', 'scripts/x.ts': '' }
		]
	])('%s flags the failing fixture and passes the fixed one', (_, rule, failing, passing) => {
		expect(run(rule, failing)).not.toEqual([]);
		expect(run(rule, passing)).toEqual([]);
	});

	it('reports an allow-list entry that suppresses nothing', () => {
		const list = new AllowList('scripts/repo-rules.ts', 'html', { a: 'used', b: 'stale' });
		expect(list.has('a')).toBe(true);
		expect(list.unused().map((v) => v.msg)).toEqual([
			'allow-list entry "b" suppresses nothing - delete it'
		]);
	});
});
