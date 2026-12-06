import { expect, it } from 'vitest';
import { z } from 'zod';
import { FieldError } from './app-error';
import { parse } from './parse';

it('returns what the schema made of the input', () => {
	const schema = z.object({ name: z.string().trim(), seats: z.coerce.number().int() });
	expect(parse(schema, { name: ' acme ', seats: '3' })).toEqual({ name: 'acme', seats: 3 });
});

it('throws an invalid FieldError keeping the first message per path', () => {
	const schema = z.object({
		title: z.string().min(1, 'Title is required').max(3, 'Too long'),
		tags: z.array(z.string().min(2, 'Short tag'))
	});
	expect(() => parse(schema, { title: '', tags: ['a'] })).toThrow(
		expect.objectContaining({
			code: 'invalid',
			status: 400,
			fields: { title: 'Title is required', 'tags.0': 'Short tag' }
		})
	);
});

it('keys a root issue as input', () => {
	try {
		parse(z.string(), 4);
	} catch (error) {
		expect(error).toBeInstanceOf(FieldError);
		expect(Object.keys((error as FieldError).fields)).toEqual(['input']);
	}
});
