import type { MaintenanceRepository } from '@template/core/maintenance/ports';
import { lt } from 'drizzle-orm';
import type { Db } from '../client';
import { session, verification } from '../schema';

export function maintenanceRepository(db: Db): MaintenanceRepository {
	return {
		async purgeExpired(now) {
			const [sessions, verifications] = await Promise.all([
				db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id }),
				db
					.delete(verification)
					.where(lt(verification.expiresAt, now))
					.returning({ id: verification.id })
			]);
			return { sessions: sessions.length, verifications: verifications.length };
		}
	};
}
