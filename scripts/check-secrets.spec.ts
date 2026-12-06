import { expect, it } from 'vitest';
import { secrets } from './check-secrets';
import { index } from './lib/files';
import { tempRepo } from './lib/temp-repo';

function check(files: Record<string, string>) {
	return secrets(index(tempRepo(files).root))
		.map((v) => `${v.file}: ${v.msg}`)
		.toSorted();
}

it('flags a tracked key and a secret in wrangler.jsonc', () => {
	expect(
		check({
			'apps/web/src/aws.ts': `const id = 'AKIA${'Q'.repeat(16)}';`,
			'apps/web/src/creem.ts': `const key = 'creem_live_${'a'.repeat(20)}';`,
			'apps/web/src/db.ts': `const url = 'postgres://app:hunter2\x40db.example.com/app';`,
			'apps/web/wrangler.jsonc': `{\n  "vars": {\n    "CREEM_API_KEY": "x"\n  }\n}`
		})
	).toEqual([
		'apps/web/src/aws.ts: looks like a AWS access key id',
		'apps/web/src/creem.ts: looks like a Creem API key',
		'apps/web/src/db.ts: looks like a credential in a URL',
		'apps/web/wrangler.jsonc: CREEM_API_KEY is a secret - use `wrangler secret put`, never wrangler.jsonc'
	]);
});

it('passes placeholders and secrets left to wrangler secret put', () => {
	expect(
		check({
			'apps/web/src/aws.ts': `const id = env.R2_ACCESS_KEY_ID;`,
			'apps/web/src/dev.ts': `const url = 'postgresql://postgres:postgres@localhost:5432/app';`,
			'apps/web/wrangler.jsonc': `{ "vars": { "PUBLIC_URL": "https://example.com" } }`
		})
	).toEqual([]);
});
