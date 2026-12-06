import { z } from 'zod';

export const billingInput = z.object({ organizationId: z.string().trim().min(1).max(255) });

export const checkoutInput = billingInput.extend({
	planId: z.string().max(50),
	successUrl: z.url(),
	analytics: z.boolean().default(false)
});

export const cancelInput = billingInput.extend({
	mode: z.enum(['immediate', 'scheduled']).default('scheduled'),
	analytics: z.boolean().default(false)
});
