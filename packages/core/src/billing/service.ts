import { AppError } from '@template/errors/app-error';
import { log } from '@template/errors/log';
import { parse } from '@template/errors/parse';
import { captureIfConsented } from '../analytics/service';
import { can, type Actor } from '../organizations/domain';
import { requirePermission } from '../organizations/service';
import {
	availablePlans,
	bestPlan,
	classifyBillingTransition,
	ENTITLED_STATUSES,
	entitledPlans,
	isEntitled,
	planById,
	planForProductId,
	type BillingEvent,
	type BillingTransition,
	type Plan,
	type PlanId,
	type PlanLimits,
	type ProductCatalog,
	type Purchase,
	type PurchaseSnapshot,
	type Subscription,
	type SubscriptionSnapshot,
	type WebhookStatus
} from './domain';
import type { BillingPorts, BillingRepository } from './ports';
import { billingInput, cancelInput, checkoutInput } from './validation';

export async function planForOrg(ports: BillingPorts, organizationId: string): Promise<Plan> {
	const [subscription, purchases] = await Promise.all([
		ports.billing.findSubscription(organizationId),
		ports.billing.listPaidPurchases(organizationId)
	]);
	return bestPlan(entitledPlans(ports.products, subscription, purchases));
}

export async function requireWithinLimit(
	ports: BillingPorts,
	organizationId: string,
	key: keyof PlanLimits,
	currentCount: number
): Promise<void> {
	const limit = (await planForOrg(ports, organizationId)).limits[key];
	if (limit !== null && currentCount >= limit) {
		throw new AppError(
			'limit_reached',
			`You've reached your plan's limit of ${limit}. Upgrade to add more.`
		);
	}
}

export async function requireActiveSubscription(
	ports: BillingPorts,
	organizationId: string
): Promise<Subscription | Purchase> {
	const [subscription, purchases] = await Promise.all([
		ports.billing.findSubscription(organizationId),
		ports.billing.listPaidPurchases(organizationId)
	]);
	if (subscription && isEntitled(subscription)) return subscription;
	if (purchases[0]) return purchases[0];
	throw new AppError('forbidden', 'This organization does not have an active subscription');
}

export function getCatalog(ports: BillingPorts): { plans: Plan[]; configured: boolean } {
	return { plans: availablePlans(ports.products), configured: ports.provider.configured };
}

export async function getBillingOverview(ports: BillingPorts, actor: Actor, input: unknown) {
	const { organizationId } = parse(billingInput, input);
	const membership = await requirePermission(ports.organizations, actor, organizationId, {
		billing: ['read']
	});
	const [subscription, purchases, lastReceivedAt] = await Promise.all([
		ports.billing.findSubscription(organizationId),
		ports.billing.listPaidPurchases(organizationId),
		ports.billing.lastWebhookAt()
	]);
	const plans = entitledPlans(ports.products, subscription, purchases);
	const offered = availablePlans(ports.products);
	return {
		subscription,
		entitled: plans.length > 0,
		plan: bestPlan(plans),
		availablePlans: offered,
		configured: offered.length > 0 && ports.provider.configured,
		canManage: can(membership.role, { billing: ['manage'] }),
		webhook: { secretSet: ports.provider.webhookConfigured, lastReceivedAt }
	};
}

export async function checkout(ports: BillingPorts, actor: Actor, input: unknown): Promise<string> {
	const { organizationId, planId, successUrl, analytics } = parse(checkoutInput, input);
	if (!planById(planId)?.paid) throw new AppError('invalid', 'Unknown plan');
	const productId = ports.products[planId as PlanId];
	if (!productId) throw new AppError('internal', `${planId} is not configured for sale`);
	await requirePermission(ports.organizations, actor, organizationId, { billing: ['manage'] });
	if ((await planForOrg(ports, organizationId)).paid) {
		throw new AppError('conflict', 'This organization is already on a paid plan');
	}

	const email = await ports.billing.findUserEmail(actor.id);
	if (!email) throw new AppError('not_found', 'User not found');

	const session = await ports.provider.createCheckout({
		productId,
		successUrl,
		email,
		requestId: crypto.randomUUID(),
		metadata: { organizationId, userId: actor.id }
	});
	log.info('billing_checkout_started', { orgId: organizationId, checkoutId: session.id });
	captureIfConsented(ports.analytics, analytics, {
		event: 'checkout_started',
		distinctId: actor.id,
		properties: { orgId: organizationId, productId }
	});
	return session.url;
}

// Onboarding offers checkout only when the plan is on sale; otherwise the user lands in the app.
export async function checkoutIfOffered(
	ports: BillingPorts,
	actor: Actor,
	input: unknown
): Promise<string | null> {
	const { planId } = parse(checkoutInput, input);
	if (!ports.provider.configured || !planById(planId)?.paid) return null;
	if (!ports.products[planId as PlanId]) return null;
	return checkout(ports, actor, input);
}

async function managedSubscription(ports: BillingPorts, actor: Actor, organizationId: string) {
	await requirePermission(ports.organizations, actor, organizationId, { billing: ['manage'] });
	const subscription = await ports.billing.findSubscription(organizationId);
	if (!subscription) throw new AppError('not_found', 'No subscription for this organization');
	return subscription;
}

export async function openBillingPortal(
	ports: BillingPorts,
	actor: Actor,
	input: unknown
): Promise<string> {
	const { organizationId } = parse(billingInput, input);
	const subscription = await managedSubscription(ports, actor, organizationId);
	return ports.provider.portalUrl(subscription.creemCustomerId);
}

export async function cancelSubscription(
	ports: BillingPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { organizationId, mode, analytics } = parse(cancelInput, input);
	const subscription = await managedSubscription(ports, actor, organizationId);
	await ports.provider.cancelSubscription(subscription.creemSubscriptionId, mode);
	log.info('billing_cancel_requested', { orgId: organizationId, mode });
	captureIfConsented(ports.analytics, analytics, {
		event: 'subscription_canceled',
		distinctId: actor.id,
		properties: { orgId: organizationId, mode }
	});
}

export async function syncSubscription(
	ports: BillingPorts,
	actor: Actor,
	input: unknown
): Promise<{ status: string }> {
	const { organizationId } = parse(billingInput, input);
	const current = await managedSubscription(ports, actor, organizationId);
	let snapshot;
	try {
		snapshot = await ports.provider.fetchSubscription(current.creemSubscriptionId);
	} catch (e) {
		log.warn('billing_resync_failed', { orgId: organizationId, error: e });
		throw new AppError('internal', 'Could not reach Creem to resync the subscription');
	}
	await ports.billing.saveSubscription({ ...snapshot, organizationId, lastEventAt: new Date() });
	log.info('billing_resynced', { orgId: organizationId, status: snapshot.status });
	return { status: snapshot.status };
}

export async function handleWebhook(
	ports: BillingPorts,
	rawBody: string,
	headers: Headers
): Promise<{ status: WebhookStatus }> {
	if (!ports.provider.webhookConfigured) {
		log.error('billing_webhook_unconfigured');
		throw new AppError('internal', 'Billing webhook is not configured');
	}
	let event: BillingEvent;
	try {
		event = await ports.provider.verifyWebhook(rawBody, headers);
	} catch (e) {
		log.warn('billing_webhook_rejected', { reason: e instanceof Error ? e.message : String(e) });
		throw new AppError('unauthorized', 'Invalid webhook');
	}
	return applyWebhookEvent(ports, event);
}

interface Notice {
	organizationId: string;
	transition: BillingTransition;
	plan: Plan;
}

interface Outcome {
	status: WebhookStatus;
	notice?: Notice | null;
}

export async function applyWebhookEvent(
	ports: BillingPorts,
	event: BillingEvent
): Promise<{ status: WebhookStatus }> {
	const outcome = await ports.billing.transaction((tx) => applyEvent(tx, ports.products, event));
	if (outcome.notice) ports.defer(notifyBillingManagers(ports, outcome.notice));
	return { status: outcome.status };
}

async function applyEvent(
	tx: BillingRepository,
	products: ProductCatalog,
	event: BillingEvent
): Promise<Outcome> {
	const tag = { id: event.id, type: event.type };
	if (!(await tx.claimWebhookEvent(event.id, event.type))) {
		log.info('billing_webhook_duplicate', tag);
		return { status: 'duplicate' };
	}
	if (event.subscription) return applySubscription(tx, products, event, event.subscription);
	if (event.purchase) return applyPurchase(tx, products, event, event.purchase);
	log.info('billing_webhook_ignored', tag);
	return { status: 'ignored' };
}

function knownPlan(
	products: ProductCatalog,
	event: BillingEvent,
	organizationId: string,
	productId: string
) {
	const plan = planForProductId(products, productId);
	const unknown = !plan.paid && Boolean(productId);
	if (unknown) {
		log.error('billing_webhook_unknown_product', {
			id: event.id,
			orgId: organizationId,
			productId
		});
	}
	return { plan, unknown };
}

async function applyPurchase(
	tx: BillingRepository,
	products: ProductCatalog,
	event: BillingEvent,
	order: PurchaseSnapshot
): Promise<Outcome> {
	const tag = { id: event.id, type: event.type };
	if (order.status === 'refunded') {
		const refunded = await tx.refundPurchase(order.creemOrderId);
		if (!refunded) {
			log.info('billing_webhook_ignored', tag);
			return { status: 'ignored' };
		}
		log.info('billing_webhook_applied', { ...tag, status: 'refunded' });
		return {
			status: 'applied',
			notice: {
				organizationId: refunded.organizationId,
				transition: 'canceled',
				plan: planForProductId(products, refunded.creemProductId)
			}
		};
	}

	const organizationId = order.organizationId;
	if (!organizationId) {
		log.warn('billing_webhook_unmapped', tag);
		return { status: 'unmapped' };
	}
	const { plan, unknown } = knownPlan(products, event, organizationId, order.creemProductId);
	if (!(await tx.addPurchase({ ...order, organizationId, status: 'paid' }))) {
		log.info('billing_webhook_stale', tag);
		return { status: 'stale' };
	}
	log.info('billing_webhook_applied', { ...tag, status: 'paid' });
	return {
		status: 'applied',
		notice: unknown ? null : { organizationId, transition: 'active', plan }
	};
}

async function applySubscription(
	tx: BillingRepository,
	products: ProductCatalog,
	event: BillingEvent,
	snapshot: SubscriptionSnapshot
): Promise<Outcome> {
	const tag = { id: event.id, type: event.type };
	const eventAt = new Date(event.createdAt);
	const organizationId =
		snapshot.organizationId ?? (await tx.findSubscriptionOrg(snapshot.creemSubscriptionId));
	if (!organizationId) {
		log.warn('billing_webhook_unmapped', tag);
		return { status: 'unmapped' };
	}

	const current = await tx.findSubscription(organizationId);
	const sameSub = current?.creemSubscriptionId === snapshot.creemSubscriptionId;
	// Older than the current row is stale for any subscription; a different one must also be entitled.
	if (
		current &&
		(current.lastEventAt >= eventAt || (!sameSub && !ENTITLED_STATUSES[snapshot.status]))
	) {
		log.info('billing_webhook_stale', tag);
		return { status: 'stale' };
	}

	const next: Subscription = {
		organizationId,
		creemCustomerId: snapshot.creemCustomerId,
		creemSubscriptionId: snapshot.creemSubscriptionId,
		creemProductId: snapshot.creemProductId,
		status: snapshot.status,
		currentPeriodEnd:
			snapshot.currentPeriodEnd ?? (sameSub ? current.currentPeriodEnd : null) ?? null,
		lastEventAt: eventAt
	};
	const { plan, unknown } = knownPlan(products, event, organizationId, snapshot.creemProductId);
	const transition = classifyBillingTransition(current, next);
	await tx.saveSubscription(next, true);

	log.info('billing_webhook_applied', { ...tag, status: snapshot.status });
	return {
		status: 'applied',
		notice: transition && !unknown ? { organizationId, transition, plan } : null
	};
}

async function notifyBillingManagers(ports: BillingPorts, notice: Notice): Promise<void> {
	const contacts = await ports.billing.listContacts(notice.organizationId);
	const { plan, transition } = notice;
	await Promise.all(
		contacts
			.filter((contact) => can(contact.role, { billing: ['manage'] }))
			.map((contact) =>
				ports.mailer.sendBillingNotice({
					to: contact.email,
					locale: contact.locale,
					notice: transition === 'active' && plan.oneTime ? 'lifetime' : transition,
					plan
				})
			)
	);
}
