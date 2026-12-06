import { expect, it } from 'vitest';
import { i18nRule } from './check-i18n';
import { tempRepo } from './lib/temp-repo';

const SETTINGS = JSON.stringify({
	baseLocale: 'en',
	locales: ['en'],
	'plugin.inlang.messageFormat': { pathPattern: './messages/{locale}.json' }
});
const EN = { $schema: 'x', save: 'Save', hello: 'Hello {name}' };
const PAGE = `<script lang="ts">import * as m from '#lib/paraglide/messages.js';</script>
<button title={m.save()}>{m.hello({ name: 'x' })}</button>`;
function check(files: Record<string, string>) {
	const ctx = tempRepo({
		'apps/web/project.inlang/settings.json': SETTINGS,
		'apps/web/messages/en.json': JSON.stringify(EN),
		'apps/web/src/routes/+page.svelte': PAGE,
		...files
	});
	return i18nRule(ctx).map((v) => `${v.file}:${v.line} ${v.msg}`);
}

it('flags a missing key, an unused key and hard-coded copy', () => {
	expect(
		check({
			'apps/web/messages/en.json': JSON.stringify({ save: 'Save', gone: 'Gone' }),
			'apps/web/src/routes/+page.svelte': PAGE.replace('{m.hello', 'Hi {m.hello')
		})
	).toEqual([
		'apps/web/messages/en.json:0 gone is never used: delete it',
		'apps/web/src/routes/+page.svelte:2 m.hello() is not a message key',
		'apps/web/src/routes/+page.svelte:2 "Hi" is hard-coded: use a Paraglide message'
	]);
});

it('passes used messages and technical attributes', () => {
	expect(
		check({ 'apps/web/src/routes/+page.svelte': `${PAGE}\n<a href="/x" class="flex"></a>` })
	).toEqual([]);
});
