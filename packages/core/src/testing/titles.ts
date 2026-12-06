import fc from 'fast-check';

export const nonBlankTitle = fc
	.string({ minLength: 1, maxLength: 200 })
	.filter((s) => s.trim().length > 0);

export const blankTitle = fc.array(fc.constantFrom(' ', '\t', '\n')).map((chars) => chars.join(''));
