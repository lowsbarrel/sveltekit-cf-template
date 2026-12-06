import type { UploadPolicy } from '../storage/domain';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const AVATAR_POLICY: UploadPolicy = {
	allowedTypes: AVATAR_TYPES,
	maxBytes: AVATAR_MAX_BYTES
};

export function isAllowedAvatar(file: { type: string; size: number }): boolean {
	return (AVATAR_TYPES as readonly string[]).includes(file.type) && file.size <= AVATAR_MAX_BYTES;
}

export const ERASURES_PREFIX = 'erasures/';

// Every actor-scoped R2 key lives here so eraseUserData can reach all of them.
export const avatarKey = (userId: string): string => `avatars/${userId}`;

export const erasureKey = (userId: string): string => `${ERASURES_PREFIX}${userId}.json`;

export const erasedUserId = (key: string): string | null =>
	key.startsWith(ERASURES_PREFIX) && key.endsWith('.json')
		? key.slice(ERASURES_PREFIX.length, -'.json'.length) || null
		: null;

export interface UserSession {
	id: string;
	ipAddress: string | null;
	userAgent: string | null;
	createdAt: Date;
	updatedAt: Date;
	expiresAt: Date;
}

export interface UserPasskey {
	id: string;
	name: string | null;
	deviceType: string;
	createdAt: Date;
}

export interface OwnedSubscription {
	status: string;
	currentPeriodEnd: Date | null;
}
