import type { AccountRepository } from '@template/core/accounts/ports';
import { and, desc, eq, gt, inArray, ne } from 'drizzle-orm';
import type { Db } from '../client';
import { account, member, passkey, session, subscription, user } from '../schema';

export function accountRepository(db: Db): AccountRepository {
	return {
		async emailFor(userId) {
			const [found] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
			return found?.email ?? null;
		},
		async setImage(userId, image) {
			const rows = await db
				.update(user)
				.set({ image })
				.where(eq(user.id, userId))
				.returning({ id: user.id });
			return rows.length > 0;
		},
		async completeOnboarding(userId, at) {
			const rows = await db
				.update(user)
				.set({ onboardedAt: at })
				.where(eq(user.id, userId))
				.returning({ id: user.id });
			return rows.length > 0;
		},
		async hasPassword(userId) {
			const rows = await db
				.select({ id: account.id })
				.from(account)
				.where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
				.limit(1);
			return rows.length > 0;
		},
		listSessions(userId, now) {
			return db
				.select({
					id: session.id,
					ipAddress: session.ipAddress,
					userAgent: session.userAgent,
					createdAt: session.createdAt,
					updatedAt: session.updatedAt,
					expiresAt: session.expiresAt
				})
				.from(session)
				.where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
				.orderBy(desc(session.updatedAt));
		},
		async revokeSession(userId, sessionId) {
			const rows = await db
				.delete(session)
				.where(and(eq(session.id, sessionId), eq(session.userId, userId)))
				.returning({ id: session.id });
			return rows.length > 0;
		},
		async revokeOtherSessions(userId, keepSessionId) {
			await db
				.delete(session)
				.where(and(eq(session.userId, userId), ne(session.id, keepSessionId)));
		},
		listPasskeys(userId) {
			return db
				.select({
					id: passkey.id,
					name: passkey.name,
					deviceType: passkey.deviceType,
					createdAt: passkey.createdAt
				})
				.from(passkey)
				.where(eq(passkey.userId, userId))
				.orderBy(desc(passkey.createdAt));
		},
		async deletePasskey(userId, id) {
			const rows = await db
				.delete(passkey)
				.where(and(eq(passkey.id, id), eq(passkey.userId, userId)))
				.returning({ id: passkey.id });
			return rows.length > 0;
		},
		ownedSubscriptions(userId) {
			const owned = db
				.select({ organizationId: member.organizationId })
				.from(member)
				.where(and(eq(member.userId, userId), eq(member.role, 'owner')));
			return db
				.select({ status: subscription.status, currentPeriodEnd: subscription.currentPeriodEnd })
				.from(subscription)
				.where(inArray(subscription.organizationId, owned));
		},
		async deleteUser(userId) {
			const rows = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id });
			return rows.length > 0;
		}
	};
}
