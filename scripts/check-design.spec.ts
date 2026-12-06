import { expect, it } from 'vitest';
import { designRule } from './check-design';
import { tempRepo } from './lib/temp-repo';

const check = (files: Record<string, string>) =>
	designRule(tempRepo(files)).map((v) => `${v.file}:${v.line} ${v.msg}`);

it('flags raw palette, hex colors and local CSS in components', () => {
	expect(
		check({
			'apps/web/src/routes/+page.svelte':
				'<p class="text-blue-600 ring-sky-300">a</p>\n<p class="bg-white text-primary-700">b</p>\n<style>p {}</style>',
			'packages/ui/src/components/ui/Card.svelte': '<div class="border-gray-200 fill-[#fff]"></div>'
		})
	).toEqual([
		'apps/web/src/routes/+page.svelte:2 `text-primary-*` - use `text-link`, readable in dark mode (`text-primary-7`)',
		'apps/web/src/routes/+page.svelte:1 raw palette - use the `primary-*` brand token or a semantic token so dark mode works (`text-blue-6`)',
		'apps/web/src/routes/+page.svelte:1 raw palette - use the `primary-*` brand token or a semantic token so dark mode works (`ring-sky-3`)',
		'apps/web/src/routes/+page.svelte:2 raw palette - use the `primary-*` brand token or a semantic token so dark mode works (`bg-white`)',
		'apps/web/src/routes/+page.svelte:3 local CSS - use utilities or extend the primitive in packages/ui (`<style`)',
		'packages/ui/src/components/ui/Card.svelte:1 raw palette - use the `primary-*` brand token or a semantic token so dark mode works (`border-gray-2`)',
		'packages/ui/src/components/ui/Card.svelte:1 hex color - define a token in packages/ui/src/app.css (`#fff`)'
	]);
});

it('passes tokens and the token home', () => {
	expect(
		check({
			'apps/web/src/routes/+page.svelte': '<p class="bg-background text-link bg-primary-600">a</p>',
			'packages/ui/src/app.css':
				':root { --background: #fff; } .x { color: var(--color-gray-900); }'
		})
	).toEqual([]);
});
