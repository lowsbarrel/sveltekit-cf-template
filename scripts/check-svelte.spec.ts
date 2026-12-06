import { describe, expect, it } from 'vitest';
import { checkSvelte } from './check-svelte';

const UI = 'packages/ui/src/fixture.svelte';
const APP = 'apps/web/src/lib/fixture.svelte';
const PAGE = 'apps/web/src/routes/fixture/+page.svelte';
const ts = (body: string, markup: string) =>
	`<script lang="ts">\n${body}\n</script>\n\n${markup}\n`;
const props = "let { a, items }: { a: string; items: string[] } = $props();\nconst id = 'x';";

const CASES: [rule: string, file: string, source: string, count: number][] = [
	['block-lang', UI, '<script>\n\tlet a = $state(1);\n</script>\n\n{a}\n', 1],
	['button-has-type', UI, ts('', '<button>x</button>\n<button type="foo">y</button>'), 2],
	[
		'no-bind-value-on-checkable-inputs',
		UI,
		ts("let v = $state('');", '<input type="checkbox" bind:value={v} />'),
		1
	],
	[
		'no-target-blank',
		UI,
		ts(
			'',
			'<a href="https://x.com" target="_blank">x</a>\n<a href="https://x.com" target="_blank" rel="noopener noreferrer">y</a>'
		),
		1
	],
	['shorthand-attribute', UI, ts(props, '<p id={id}>{a}{items}</p>\n<p {id}></p>'), 1],
	['no-at-html-tags', UI, ts(props, '{@html a}{items}{id}'), 1],
	['no-dupe-style-properties', UI, ts('', '<div style="color: red; color: blue"></div>'), 2],
	['require-each-key', UI, ts(props, '{#each items as item}{item}{/each}{a}{id}'), 1],
	['valid-prop-names-in-kit-pages', PAGE, ts('let { data, foo } = $props();', '{data}{foo}'), 1],
	['no-unused-props', UI, ts('let { a }: { a: string; b: number } = $props();', '{a}'), 1],
	['prefer-const', UI, ts('let count = $state(0);', '{count}'), 1],
	['valid-compile', UI, ts('', '<img src="x" />'), 1],
	['no-inline-styles', APP, ts('', '<div style="color: red"></div>'), 1],
	['no-inline-styles', UI, ts('', '<div style="color: red"></div>'), 0],
	['no-restricted-html-elements', APP, ts('', '<table></table>\n<svg></svg>'), 2],
	['no-restricted-html-elements', UI, ts('', '<table></table>'), 0],
	['no-restricted-syntax', APP, ts('', '<input type="text" />\n<input type="hidden" />'), 1],
	['no-restricted-imports', APP, ts("import { Dialog } from 'bits-ui';", '<Dialog.Root />'), 1],
	['no-restricted-imports', UI, ts("import { Dialog } from 'bits-ui';", '<Dialog.Root />'), 0],
	[
		'no-at-html-tags',
		UI,
		ts(props, '<!-- check-svelte-ignore no-at-html-tags -->\n{@html a}{items}{id}'),
		0
	],
	[
		'no-implicit-form-reset',
		APP,
		ts(
			'let { a }: { a: string } = $props();\nlet pending = $state(false);',
			'<form use:enhance><Input name="a" value={a} /></form>\n<form use:enhance={() => async ({ update }) => { await update(); }}><Input name="a" value={a} /></form>\n<form use:enhance={() => async ({ update }) => { await update({ reset: false }); }}><Input name="a" value={a} /></form>\n<form use:enhance={() => async ({ result }) => { pending = result.type === "x"; }}><Input name="a" value={a} /></form>\n<form use:enhance={imported}><Input name="a" value={a} /></form>'
		),
		2
	],
	[
		'no-implicit-form-reset',
		APP,
		ts(
			'let { data } = $props();\nconst { form, enhance } = superForm(data.form);',
			'<form use:enhance><Input name="a" bind:value={$form.a} /></form>'
		),
		0
	]
];

describe('check-svelte', () => {
	it.each(CASES)('%s in %s (case %#)', (rule, file, source, count) => {
		expect(checkSvelte(file, source).filter((f) => f.rule === rule)).toHaveLength(count);
	});

	it('reports nothing for a clean component', () => {
		const source = ts(props, '<p {id}>{a}</p>\n{#each items as item (item)}{item}{/each}');
		expect(checkSvelte(UI, source)).toEqual([]);
	});

	it('flags an ignore that suppresses nothing', () => {
		const source = ts('', '<!-- check-svelte-ignore no-at-html-tags -->\n<p>x</p>');
		expect(checkSvelte(UI, source)).toMatchObject([
			{
				rule: 'unused-ignore',
				message: 'check-svelte-ignore no-at-html-tags suppresses nothing - delete it'
			}
		]);
	});
});
