import { z } from 'zod';

export const sinceInput = z.object({ sinceId: z.number() });

export const markReadInput = z.object({
	id: z.number().int().optional(),
	all: z.boolean().optional()
});
