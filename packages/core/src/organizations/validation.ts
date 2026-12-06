import { z } from 'zod';

const id = z.string().trim().min(1).max(255);

export const organizationInput = z.object({ organizationId: id });

export const renameOrganizationInput = organizationInput.extend({
	name: z.string().trim().min(1).max(100)
});

export const setActiveOrganizationInput = organizationInput.extend({ sessionId: id });

export const invitationInput = z.object({ invitationId: id });
