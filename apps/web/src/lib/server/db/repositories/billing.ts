import type { BillingRepository } from '@template/core/billing/ports';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../client';
import { member, purchase, subscription, user, webhookEvent } from '../schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const SUBSCRIPTION = {
	organizationId: subscription.organizationId,
	creemCustomerId: subscription.creemCustomerId,
	creemSubscriptionId: subscription.creemSubscriptionId,
	creemProductId: subscription.creemProductId,
	status: subscription.status,
	currentPeriodEnd: subscription.currentPeriodEnd,
	lastEventAt: subscription.lastEventAt
};

const PURCHASE = {
	organizationId: purchase.organizationId,
	creemOrderId: purchase.creemOrderId,
	creemCustomerId: purchase.creemCustomerId,
	creemProductId: purchase.creemProductId,
	status: purchase.status,
	purchasedAt: purchase.purchasedAt
};

export function billingRepository(db: Db | Tx): BillingRepository {
	return {
		transaction(run) {
			return db.transaction((tx) => run(billingRepository(tx)));
		},
		async findSubscription(organizationId) {
			const [found] = await db
				.select(SUBSCRIPTION)
				.from(subscription)
				.where(eq(subscription.organizationId, organizationId));
			return found ?? null;
		},
		async findSubscriptionOrg(creemSubscriptionId) {
			const [found] = await db
				.select({ organizationId: subscription.organizationId })
				.from(subscription)
				.where(eq(subscription.creemSubscriptionId, creemSubscriptionId));
			return found?.organizationId ?? null;
		},
		async saveSubscription({ organizationId, ...values }, onlyIfNewer = false) {
			await db
				.insert(subscription)
				.values({ id: crypto.randomUUID(), organizationId, ...values })
				.onConflictDoUpdate({
					target: subscription.organizationId,
					set: values,
					...(onlyIfNewer
						? {
								setWhere: sql`${subscription.creemSubscriptionId} <> ${values.creemSubscriptionId} or ${subscription.lastEventAt} <= ${values.lastEventAt.toISOString()}::timestamptz`
							}
						: {})
				});
		},
		listPaidPurchases(organizationId) {
			return db
				.select(PURCHASE)
				.from(purchase)
				.where(and(eq(purchase.organizationId, organizationId), eq(purchase.status, 'paid')));
		},
		async addPurchase(values) {
			const inserted = await db
				.insert(purchase)
				.values({ id: crypto.randomUUID(), ...values })
				.onConflictDoNothing({ target: purchase.creemOrderId })
				.returning({ id: purchase.id });
			return inserted.length > 0;
		},
		async refundPurchase(creemOrderId) {
			const [refunded] = await db
				.update(purchase)
				.set({ status: 'refunded' })
				.where(and(eq(purchase.creemOrderId, creemOrderId), eq(purchase.status, 'paid')))
				.returning(PURCHASE);
			return refunded ?? null;
		},
		async claimWebhookEvent(id, type) {
			const claimed = await db
				.insert(webhookEvent)
				.values({ id, provider: 'creem', eventType: type })
				.onConflictDoNothing()
				.returning({ id: webhookEvent.id });
			return claimed.length > 0;
		},
		async lastWebhookAt() {
			const [last] = await db
				.select({ at: webhookEvent.receivedAt })
				.from(webhookEvent)
				.where(eq(webhookEvent.provider, 'creem'))
				.orderBy(desc(webhookEvent.receivedAt))
				.limit(1);
			return last?.at ?? null;
		},
		listContacts(organizationId) {
			return db
				.select({ email: user.email, locale: user.locale, role: member.role })
				.from(member)
				.innerJoin(user, eq(member.userId, user.id))
				.where(eq(member.organizationId, organizationId));
		},
		async findUserEmail(userId) {
			const [found] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
			return found?.email ?? null;
		}
	};
}
