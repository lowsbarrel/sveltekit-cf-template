import { describe, expect, it } from 'vitest';
import { index } from './lib/files';
import { RULES } from './rules';

describe('the invariant runner', () => {
	it('registers every exported rule, so no checker exists that no gate runs', () => {
		const files = index();
		const exported = files
			.sources('scripts', '.ts')
			.flatMap((p) =>
				[...files.read(p).matchAll(/^export (?:async )?(?:function|const) (\w+Rule)\b/gm)].map(
					([, name]) => name ?? ''
				)
			);
		const byName = (a: string, b: string) => a.localeCompare(b);
		expect(exported.toSorted(byName)).toEqual(
			Object.values(RULES)
				.map((rule) => rule.name)
				.toSorted(byName)
		);
	});
});
