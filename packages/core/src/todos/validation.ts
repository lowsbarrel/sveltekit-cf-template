import { z } from 'zod';

export const todoTitle = z.string().trim().min(1).max(200);

export const addTodoInput = z.object({
	organizationId: z.string().trim().min(1).max(255),
	title: todoTitle
});

export const setTodoDoneInput = z.object({
	id: z.coerce.number().int().positive(),
	done: z.union([z.boolean(), z.stringbool()])
});
