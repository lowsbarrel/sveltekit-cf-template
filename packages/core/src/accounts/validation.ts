import { z } from 'zod';

const id = z.string().trim().min(1).max(255);

export const avatarUploadInput = z.object({ contentType: z.string(), size: z.number() });

export const revokeSessionInput = z.object({ id, currentSessionId: id.nullish() });

export const revokeOtherSessionsInput = z.object({ currentSessionId: id });

export const passkeyInput = z.object({ id });
