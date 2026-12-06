import type { NotificationRepository } from '@template/core/notifications/ports';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../client';
import { notification } from '../schema';

const NOTIFICATION = {
	id: notification.id,
	userId: notification.userId,
	kind: notification.kind,
	bodyKey: notification.bodyKey,
	params: notification.params,
	href: notification.href,
	readAt: notification.readAt,
	createdAt: notification.createdAt,
	updatedAt: notification.updatedAt
};

export function notificationRepository(db: Db): NotificationRepository {
	return {
		insert(rows) {
			return db.insert(notification).values(rows).returning(NOTIFICATION);
		},
		listInbox(userId, limit) {
			return db
				.select(NOTIFICATION)
				.from(notification)
				.where(and(eq(notification.userId, userId), eq(notification.kind, 'message')))
				.orderBy(desc(notification.id))
				.limit(limit);
		},
		async latestId(userId) {
			const [found] = await db
				.select({ id: notification.id })
				.from(notification)
				.where(eq(notification.userId, userId))
				.orderBy(desc(notification.id))
				.limit(1);
			return found?.id ?? 0;
		},
		listSince(userId, sinceId, limit) {
			return db
				.select(NOTIFICATION)
				.from(notification)
				.where(and(eq(notification.userId, userId), gt(notification.id, sinceId)))
				.orderBy(notification.id)
				.limit(limit);
		},
		async unreadCount(userId) {
			const [found] = await db
				.select({ n: count() })
				.from(notification)
				.where(
					and(
						eq(notification.userId, userId),
						eq(notification.kind, 'message'),
						isNull(notification.readAt)
					)
				);
			return found?.n ?? 0;
		},
		async markRead(userId, id) {
			const [updated] = await db
				.update(notification)
				.set({ readAt: new Date() })
				.where(and(eq(notification.id, id), eq(notification.userId, userId)))
				.returning(NOTIFICATION);
			return updated ?? null;
		},
		async markAllRead(userId) {
			await db
				.update(notification)
				.set({ readAt: new Date() })
				.where(and(eq(notification.userId, userId), isNull(notification.readAt)));
		}
	};
}
