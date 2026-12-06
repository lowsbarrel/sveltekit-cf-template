import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { blankTitle, nonBlankTitle } from '../testing/titles';
import { noteInput } from './validation';

describe('noteInput', () => {
	it('trims and accepts any title that is non-blank after trimming', () => {
		fc.assert(
			fc.property(nonBlankTitle, (title) => {
				const parsed = noteInput.parse({ title });
				expect(parsed.title).toBe(title.trim());
			})
		);
	});

	it('rejects blank titles', () => {
		fc.assert(
			fc.property(blankTitle, (blank) => {
				expect(noteInput.safeParse({ title: blank }).success).toBe(false);
			})
		);
	});

	it('accepts an optional body and defaults it away when absent', () => {
		expect(noteInput.safeParse({ title: 'ok' }).success).toBe(true);
		expect(noteInput.safeParse({ title: 'ok', body: 'some text' }).success).toBe(true);
	});
});
