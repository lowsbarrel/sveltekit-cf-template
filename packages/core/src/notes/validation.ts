import { z } from 'zod';
import { organizationInput } from '../organizations/validation';

const title = z.string().trim().min(1).max(200);
const body = z.string().trim().max(10_000);
const id = z.coerce.number().int().positive();

export const noteInput = z.object({ title, body: body.optional() });

export const createNoteInput = organizationInput.extend(noteInput.shape);

export const updateNoteInput = organizationInput.extend({
	id,
	title: title.optional(),
	body: body.optional()
});

export const deleteNoteInput = organizationInput.extend({ id });
