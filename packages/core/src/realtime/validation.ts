import { z } from 'zod';
import { organizationInput } from '../organizations/validation';

export const mintTokenInput = organizationInput.extend({ room: z.string().min(1) });
