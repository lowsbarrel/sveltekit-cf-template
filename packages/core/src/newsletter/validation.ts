import { z } from 'zod';

const invalidEmail = { error: 'Enter a valid email address' };

export const subscribeInput = z.object({
	email: z.string(invalidEmail).trim().toLowerCase().pipe(z.email(invalidEmail).max(254)),
	turnstileToken: z.string().optional().catch(undefined)
});

export const confirmInput = z.object({ token: z.string().min(1) });
