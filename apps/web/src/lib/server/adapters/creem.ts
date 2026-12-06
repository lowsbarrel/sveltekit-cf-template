import { Creem } from 'creem';
import { constructWebhookEvent } from 'creem/webhooks';
import { z } from 'zod';
import { AppError } from '@template/errors/app-error';
import { log } from '@template/errors/log';
import type {
	BillingEvent,
	ProductCatalog,
	PurchaseSnapshot,
	SubscriptionSnapshot
} from '@template/core/billing/domain';
import type { BillingProvider } from '@template/core/billing/ports';

type CreemBindings = Pick<
	Env,
	| 'CREEM_API_KEY'
	| 'CREEM_WEBHOOK_SECRET'
	| 'CREEM_PRODUCT_PRO'
	| 'CREEM_PRODUCT_TEAM'
	| 'CREEM_PRODUCT_LIFETIME'
>;

export function creemProducts(bindings: CreemBindings): ProductCatalog {
	return {
		pro: bindings.CREEM_PRODUCT_PRO,
		team: bindings.CREEM_PRODUCT_TEAM,
		lifetime: bindings.CREEM_PRODUCT_LIFETIME
	};
}

function reach<T>(request: Promise<T>): Promise<T> {
	return request.catch((error: unknown) => {
		log.warn('creem_request_failed', { error });
		throw new AppError('unavailable', 'Could not reach Creem');
	});
}

export function creemProvider(bindings: CreemBindings): BillingProvider {
	const client = () => {
		if (!bindings.CREEM_API_KEY) throw new AppError('internal', 'CREEM_API_KEY is not set');
		return new Creem({
			apiKey: bindings.CREEM_API_KEY,
			server: bindings.CREEM_API_KEY.startsWith('creem_test_') ? 'test' : 'prod'
		});
	};
	return {
		configured: Boolean(bindings.CREEM_API_KEY),
		webhookConfigured: Boolean(bindings.CREEM_WEBHOOK_SECRET),
		async createCheckout(request) {
			const checkout = await reach(
				client().checkouts.create({
					productId: request.productId,
					successUrl: request.successUrl,
					requestId: request.requestId,
					customer: { email: request.email },
					metadata: request.metadata
				})
			);
			if (!checkout.checkoutUrl) {
				throw new AppError('internal', 'Creem returned a checkout with no URL');
			}
			return { id: checkout.id, url: checkout.checkoutUrl };
		},
		async portalUrl(creemCustomerId) {
			const links = await reach(
				client().customers.generateBillingLinks({ customerId: creemCustomerId })
			);
			return links.customerPortalLink;
		},
		async cancelSubscription(creemSubscriptionId, mode) {
			await reach(
				client().subscriptions.cancel(creemSubscriptionId, { mode, onExecute: 'cancel' })
			);
		},
		async fetchSubscription(creemSubscriptionId) {
			const s = await reach(client().subscriptions.get(creemSubscriptionId));
			return {
				creemSubscriptionId: s.id,
				creemCustomerId: typeof s.customer === 'string' ? s.customer : s.customer.id,
				creemProductId: typeof s.product === 'string' ? s.product : s.product.id,
				status: s.status,
				currentPeriodEnd: s.currentPeriodEndDate ?? null
			};
		},
		async verifyWebhook(rawBody, headers) {
			const event = await constructWebhookEvent(rawBody, headers, {
				secret: bindings.CREEM_WEBHOOK_SECRET
			});
			if (!event.id) throw new AppError('invalid', 'Creem webhook has no event id');
			return parseCreemEvent({
				id: event.id,
				type: event.type,
				createdAt: event.createdAt ?? 0,
				data: event.data
			});
		}
	};
}

export interface CreemEvent {
	id: string;
	type: string;
	createdAt: number;
	data: unknown;
}

export function parseCreemEvent(event: CreemEvent): BillingEvent {
	return {
		id: event.id,
		type: event.type,
		createdAt: event.createdAt,
		subscription: subscriptionFromEvent(event),
		purchase: purchaseFromEvent(event)
	};
}

const ref = z.union([z.string(), z.object({ id: z.string() })]).transform((v) => {
	return typeof v === 'string' ? v : v.id;
});

const subscriptionObject = z.object({
	id: z.string(),
	status: z.string(),
	customer: ref,
	product: ref,
	current_period_end_date: z.iso.datetime().nullish(),
	metadata: z.record(z.string(), z.unknown()).nullish()
});

const orderObject = z.object({
	id: z.string(),
	product: z.string(),
	customer: z.string().nullish(),
	status: z.string().nullish(),
	created_at: z.string().nullish()
});

const checkoutObject = z.object({
	order: orderObject.nullish(),
	subscription: subscriptionObject.nullish(),
	customer: ref.nullish(),
	metadata: z.record(z.string(), z.unknown()).nullish()
});

const refundObject = z.object({
	order: z.union([z.string(), orderObject]).nullish(),
	customer: ref.nullish()
});

const SUBSCRIPTION_EVENTS: Record<string, true> = {
	'subscription.active': true,
	'subscription.paid': true,
	'subscription.trialing': true,
	'subscription.update': true,
	'subscription.paused': true,
	'subscription.past_due': true,
	'subscription.canceled': true,
	'subscription.scheduled_cancel': true,
	'subscription.expired': true
};

function subscriptionFromEvent(event: CreemEvent): SubscriptionSnapshot | null {
	let object: z.infer<typeof subscriptionObject> | null = null;

	if (event.type === 'checkout.completed') {
		const checkout = checkoutObject.safeParse(event.data);
		object = checkout.success ? (checkout.data.subscription ?? null) : null;
	} else if (SUBSCRIPTION_EVENTS[event.type]) {
		const parsed = subscriptionObject.safeParse(event.data);
		object = parsed.success ? parsed.data : null;
	}

	if (!object) return null;

	const organizationId = object.metadata?.['organizationId'];
	return {
		creemSubscriptionId: object.id,
		creemCustomerId: object.customer,
		creemProductId: object.product,
		status: object.status,
		currentPeriodEnd: object.current_period_end_date
			? new Date(object.current_period_end_date)
			: null,
		organizationId: typeof organizationId === 'string' ? organizationId : null
	};
}

function toDate(value: string | null | undefined, fallback: number): Date {
	const date = value ? new Date(value) : null;
	return date && !Number.isNaN(date.getTime()) ? date : new Date(fallback);
}

function purchaseFromEvent(event: CreemEvent): PurchaseSnapshot | null {
	if (event.type === 'checkout.completed') {
		const parsed = checkoutObject.safeParse(event.data);
		if (!parsed.success) return null;
		const order = parsed.data.order;
		if (!order) return null;
		const organizationId = parsed.data.metadata?.['organizationId'];
		return {
			creemOrderId: order.id,
			creemCustomerId: order.customer ?? parsed.data.customer ?? '',
			creemProductId: order.product,
			organizationId: typeof organizationId === 'string' ? organizationId : null,
			purchasedAt: toDate(order.created_at, event.createdAt),
			status: 'paid'
		};
	}

	if (event.type === 'refund.created') {
		const parsed = refundObject.safeParse(event.data);
		if (!parsed.success) return null;
		const order = parsed.data.order;
		if (!order) return null;
		if (typeof order === 'string') {
			return {
				creemOrderId: order,
				creemCustomerId: parsed.data.customer ?? '',
				creemProductId: '',
				organizationId: null,
				purchasedAt: new Date(event.createdAt),
				status: 'refunded'
			};
		}
		return {
			creemOrderId: order.id,
			creemCustomerId: order.customer ?? parsed.data.customer ?? '',
			creemProductId: order.product,
			organizationId: null,
			purchasedAt: new Date(event.createdAt),
			status: 'refunded'
		};
	}

	return null;
}
