import type { IConfiguration } from 'dependency-cruiser';

const FEATURE = '^packages/core/src/.+/';
const PURE_ERRORS = '^packages/errors/src/(?!http)';
const ZOD = '(^|/)node_modules/zod/';
const COMPOSITION_ROOT = '^apps/web/src/lib/server/(container|ports)\\.ts$';
const SERVER_ADAPTERS = '^apps/web/src/lib/server/(adapters|db)/';
const NOT_PORTABLE =
	'(^cloudflare:|^\\$app/|(^|/)node_modules/(drizzle-orm|better-auth|@better-auth|postgres|aws4fetch|creem|@sveltejs/kit)/)';

export default {
	forbidden: [
		{
			name: 'no-circular',
			severity: 'error',
			from: { path: '(.+)' },
			to: { circular: true, pathNot: '^$1$' }
		},
		{
			name: 'not-to-unresolvable',
			severity: 'error',
			from: {},
			to: {
				couldNotResolve: true,
				pathNot: [
					'^(\\$(app|env)(/|$)|cloudflare:)',
					'^\\./\\$types$',
					'^#kit-worker$',
					'^bun$',
					'^svelte/elements$'
				]
			}
		},
		{
			name: 'errors-are-pure',
			severity: 'error',
			from: { path: PURE_ERRORS },
			to: { pathNot: [PURE_ERRORS, ZOD] }
		},
		{
			name: 'domain-is-pure',
			severity: 'error',
			from: { path: `${FEATURE}domain\\.ts$` },
			to: { pathNot: ['(^|/)domain\\.ts$', PURE_ERRORS] }
		},
		{
			name: 'ports-see-only-domain',
			severity: 'error',
			from: { path: `${FEATURE}ports\\.ts$` },
			to: { pathNot: ['(^|/)(domain|ports)\\.ts$', PURE_ERRORS] }
		},
		{
			name: 'validation-sees-only-domain-and-zod',
			severity: 'error',
			from: { path: `${FEATURE}validation\\.ts$` },
			to: { pathNot: ['(^|/)(domain|validation)\\.ts$', PURE_ERRORS, ZOD] }
		},
		{
			name: 'service-sees-only-its-hexagon',
			severity: 'error',
			from: { path: `${FEATURE}service\\.ts$` },
			to: { pathNot: ['(^|/)(domain|ports|validation|service)\\.ts$', PURE_ERRORS] }
		},
		{
			name: 'core-is-portable',
			severity: 'error',
			from: { path: ['^packages/core/', PURE_ERRORS] },
			to: { path: NOT_PORTABLE }
		},
		{
			name: 'http-errors-only-in-apps',
			severity: 'error',
			from: { path: '^packages/', pathNot: '^packages/errors/src/http\\.spec\\.ts$' },
			to: { path: '^packages/errors/src/http' }
		},
		{
			name: 'routes-go-through-the-container',
			severity: 'error',
			from: { path: '^apps/web/src/routes/' },
			to: { path: SERVER_ADAPTERS }
		},
		{
			name: 'adapters-only-in-the-composition-root',
			severity: 'error',
			from: {
				path: '^apps/web/src/',
				pathNot: [
					COMPOSITION_ROOT,
					SERVER_ADAPTERS,
					'\\.spec\\.ts$',
					'^apps/web/src/(hooks\\.server|worker)\\.ts$',
					'^apps/web/src/lib/server/workflows/'
				]
			},
			to: { path: SERVER_ADAPTERS }
		},
		{
			name: 'client-never-sees-server',
			severity: 'error',
			from: {
				path: '^apps/web/src/',
				pathNot: [
					'^apps/web/src/lib/server/',
					'^apps/web/src/(hooks\\.server|worker|app\\.d)\\.ts$',
					'^apps/web/src/routes/.*\\+(page|layout)\\.server\\.ts$',
					'^apps/web/src/routes/.*\\+server\\.ts$',
					'\\.spec\\.ts$'
				]
			},
			to: { path: '^apps/web/src/lib/server/' }
		},
		{
			name: 'workspace-imports-use-package-names',
			severity: 'error',
			from: { path: '^(apps|packages)/([^/]+)/' },
			to: {
				path: '^(apps|packages)/',
				pathNot: ['^$1/$2/', '^packages/[^/]+/src/'],
				dependencyTypesNot: ['local']
			}
		}
	],
	options: {
		doNotFollow: { path: 'node_modules' },
		exclude: {
			path: [
				'(^|/)\\.svelte-kit/',
				'(^|/)\\.svelte-check/',
				'(^|/)\\.wrangler/',
				'(^|/)build/',
				'(^|/)dist/',
				'(^|/)paraglide/'
			]
		},
		tsPreCompilationDeps: true,
		tsConfig: { fileName: 'tsconfig.json' },
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['svelte', 'import', 'default'],
			extensions: ['.ts', '.js', '.svelte']
		}
	}
} satisfies IConfiguration;
