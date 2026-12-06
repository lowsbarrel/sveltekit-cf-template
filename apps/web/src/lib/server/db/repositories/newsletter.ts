import type { NewsletterRepository } from '@template/core/newsletter/ports';
import { eq } from 'drizzle-orm';
import type { Db } from '../client';
import { newsletterSubscriber } from '../schema';

export function newsletterRepository(db: Db): NewsletterRepository {
	return {
		async statusOf(email) {
			const [found] = await db
				.select({ status: newsletterSubscriber.status })
				.from(newsletterSubscriber)
				.where(eq(newsletterSubscriber.email, email))
				.limit(1);
			return found?.status ?? null;
		},
		async upsertPending(email, confirmTokenHash, confirmTokenExpiresAt) {
			await db
				.insert(newsletterSubscriber)
				.values({ email, status: 'pending', confirmTokenHash, confirmTokenExpiresAt })
				.onConflictDoUpdate({
					target: newsletterSubscriber.email,
					set: { status: 'pending', confirmTokenHash, confirmTokenExpiresAt, unsubscribedAt: null }
				});
		},
		async findByTokenHash(hash) {
			const [found] = await db
				.select({
					id: newsletterSubscriber.id,
					status: newsletterSubscriber.status,
					confirmTokenExpiresAt: newsletterSubscriber.confirmTokenExpiresAt
				})
				.from(newsletterSubscriber)
				.where(eq(newsletterSubscriber.confirmTokenHash, hash))
				.limit(1);
			return found ?? null;
		},
		async confirm(id, at) {
			await db
				.update(newsletterSubscriber)
				.set({ status: 'confirmed', confirmedAt: at })
				.where(eq(newsletterSubscriber.id, id));
		}
	};
}
