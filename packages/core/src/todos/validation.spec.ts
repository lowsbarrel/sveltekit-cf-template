import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { blankTitle, nonBlankTitle } from '../testing/titles';
import { todoTitle } from './validation';

describe('todoTitle', () => {
	it('trims and accepts any title that is non-blank after trimming', () => {
		fc.assert(
			fc.property(nonBlankTitle, (title) => {
				expect(todoTitle.parse(title)).toBe(title.trim());
			})
		);
	});

	it('rejects blank titles', () => {
		fc.assert(
			fc.property(blankTitle, (blank) => {
				expect(todoTitle.safeParse(blank).success).toBe(false);
			})
		);
	});
});
