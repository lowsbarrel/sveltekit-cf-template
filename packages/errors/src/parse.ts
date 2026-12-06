import type { z } from 'zod';
import { FieldError } from './app-error';

// Each failing path keeps its first issue's message.
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
	const result = schema.safeParse(input);
	if (result.success) return result.data;
	const fields: Record<string, string> = {};
	for (const issue of result.error.issues)
		fields[issue.path.join('.') || 'input'] ??= issue.message;
	throw new FieldError(fields);
}
