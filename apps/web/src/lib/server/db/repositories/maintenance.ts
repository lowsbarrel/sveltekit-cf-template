import type { MaintenanceRepository } from '@template/core/maintenance/ports';
import { lt } from 'drizzle-orm';
import type { Db } from '../client';
import { notification, session, verification, webhookEvent } from '../schema';

export function maintenanceRepository(db: Db): MaintenanceRepository {
	return {
		async purgeExpired({ now, notificationsBefore, webhookEventsBefore }) {
			const [sessions, verifications, notifications, webhookEvents] = await Promise.all([
				db.delete(session).where(lt(session.expiresAt, now)),
				db.delete(verification).where(lt(verification.expiresAt, now)),
				db.delete(notification).where(lt(notification.createdAt, notificationsBefore)),
				db.delete(webhookEvent).where(lt(webhookEvent.receivedAt, webhookEventsBefore))
			]);
			return {
				sessions: sessions.count,
				verifications: verifications.count,
				notifications: notifications.count,
				webhookEvents: webhookEvents.count
			};
		}
	};
}
