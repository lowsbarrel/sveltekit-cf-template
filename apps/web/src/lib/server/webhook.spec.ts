import { env } from 'cloudflare:workers';
import { FREE_PLAN } from '@template/core/billing/domain';
import type { BillingMail } from '@template/core/mailers/domain';
import {
	applyWebhookEvent,
	getBillingOverview,
	handleWebhook,
	planForOrg,
	requireActiveSubscription
} from '@template/core/billing/service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, orgId, ports, seedBillingOrg } from '../../../tests/billing-fixtures';
import { creemProvider, parseCreemEvent, type CreemEvent } from './adapters/creem';
import { purchase, subscription, webhookEvent } from './db/schema';

const billing = ports.billing;
let owner: string;

beforeEach(async () => {
	({ owner } = await seedBillingOrg());
});

function event(over: Partial<CreemEvent> = {}) {
	return parseCreemEvent({
		id: over.id ?? crypto.randomUUID(),
		type: over.type ?? 'subscription.paid',
		createdAt: over.createdAt ?? Date.parse('2026-07-14T12:00:00Z'),
		data: over.data ?? {
			id: 'sub_1',
			status: 'active',
			customer: 'cust_1',
			product: 'prod_1',
			current_period_end_date: '2099-08-14T12:00:00.000Z',
			metadata: { organizationId: orgId }
		}
	});
}

function capturing(products = billing.products) {
	const deferred: Promise<unknown>[] = [];
	const sent: BillingMail[] = [];
	const stub = {
		...billing,
		products,
		mailer: {
			...billing.mailer,
			sendBillingNotice: (mail: BillingMail) => {
				sent.push(mail);
				return Promise.resolve();
			}
		},
		defer: (p: Promise<unknown>) => void deferred.push(p)
	};
	return { stub, deferred, sent };
}

describe('webhooks', () => {
	it('applies a subscription and entitles the org', async () => {
		expect(await applyWebhookEvent(billing, event())).toEqual({ status: 'applied' });

		expect(await requireActiveSubscription(billing, orgId)).toMatchObject({
			status: 'active',
			creemSubscriptionId: 'sub_1',
			creemCustomerId: 'cust_1'
		});
	});

	it('is idempotent: Creem retries the same event id until it gets a 200', async () => {
		const retried = event({ id: 'evt_same' });
		expect(await applyWebhookEvent(billing, retried)).toEqual({ status: 'applied' });
		expect(await applyWebhookEvent(billing, retried)).toEqual({ status: 'duplicate' });

		expect(await db.select().from(subscription)).toHaveLength(1);
	});

	it('does not let a late event resurrect a cancelled plan', async () => {
		await applyWebhookEvent(
			billing,
			event({
				id: 'evt_cancel',
				type: 'subscription.canceled',
				createdAt: Date.parse('2026-07-14T12:00:00Z'),
				data: {
					id: 'sub_1',
					status: 'canceled',
					customer: 'cust_1',
					product: 'prod_1',
					metadata: { organizationId: orgId }
				}
			})
		);

		const late = event({ id: 'evt_late', createdAt: Date.parse('2026-07-14T11:00:00Z') });
		expect(await applyWebhookEvent(billing, late)).toEqual({ status: 'stale' });

		await expect(requireActiveSubscription(billing, orgId)).rejects.toMatchObject({
			code: 'forbidden'
		});
	});

	it('ignores events with nothing to persist rather than making Creem retry', async () => {
		const refund = event({ type: 'refund.created', data: { id: 'ref_1' } });
		expect(await applyWebhookEvent(billing, refund)).toEqual({ status: 'ignored' });
	});

	it('will not guess an owner for a subscription created outside our checkout', async () => {
		const orphan = event({
			data: { id: 'sub_x', status: 'active', customer: 'cust_x', product: 'prod_x' }
		});
		expect(await applyWebhookEvent(billing, orphan)).toEqual({ status: 'unmapped' });
		expect(await db.select().from(subscription)).toHaveLength(0);
	});

	const resubscribe = (periodEnd: string) =>
		applyWebhookEvent(
			billing,
			event({
				id: 'evt_2',
				createdAt: Date.parse('2026-09-01T12:00:00Z'),
				data: {
					id: 'sub_2',
					status: 'active',
					customer: 'cust_1',
					product: 'prod_1',
					current_period_end_date: periodEnd,
					metadata: { organizationId: orgId }
				}
			})
		);

	it('a superseded subscription cannot revoke a live re-subscription', async () => {
		await applyWebhookEvent(billing, event({ id: 'evt_1' }));
		await resubscribe('2099-10-01T12:00:00.000Z');

		const supersededExpiry = event({
			id: 'evt_old_expired',
			type: 'subscription.expired',
			createdAt: Date.parse('2026-10-01T12:00:00Z'),
			data: {
				id: 'sub_1',
				status: 'expired',
				customer: 'cust_1',
				product: 'prod_1',
				metadata: { organizationId: orgId }
			}
		});
		expect(await applyWebhookEvent(billing, supersededExpiry)).toEqual({ status: 'stale' });

		expect(await requireActiveSubscription(billing, orgId)).toMatchObject({
			creemSubscriptionId: 'sub_2',
			status: 'active'
		});
	});

	it('ignores an entitled event from a superseded subscription older than the current row', async () => {
		await applyWebhookEvent(billing, event({ id: 'evt_1' }));
		await resubscribe('2099-10-01T12:00:00.000Z');

		const retriedOldPaid = event({
			id: 'evt_old_paid',
			createdAt: Date.parse('2026-08-01T12:00:00Z'),
			data: {
				id: 'sub_1',
				status: 'active',
				customer: 'cust_1',
				product: 'prod_1',
				current_period_end_date: '2099-08-01T12:00:00.000Z',
				metadata: { organizationId: orgId }
			}
		});
		expect(await applyWebhookEvent(billing, retriedOldPaid)).toEqual({ status: 'stale' });

		expect(await db.select().from(subscription)).toMatchObject([{ creemSubscriptionId: 'sub_2' }]);
	});

	it('replaces the row when an org re-subscribes after cancelling', async () => {
		await applyWebhookEvent(billing, event({ id: 'evt_1' }));

		await resubscribe('2026-10-01T12:00:00.000Z');

		expect(await db.select().from(subscription)).toMatchObject([{ creemSubscriptionId: 'sub_2' }]);
	});

	it('emails only billing managers on an activating transition', async () => {
		const { stub, deferred, sent } = capturing({ pro: 'prod_1' });

		await applyWebhookEvent(stub, event());
		await Promise.all(deferred);

		expect(sent.map((mail) => [mail.to, mail.notice, mail.plan.id])).toEqual([
			['owner@example.com', 'active', 'pro']
		]);
	});

	it('flags a non-empty unmapped product, persists the row, and sends no email', async () => {
		const { stub, deferred } = capturing();
		const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		expect(await applyWebhookEvent(stub, event())).toEqual({ status: 'applied' });

		expect(spy).toHaveBeenCalledWith(
			expect.objectContaining({ event: 'billing_webhook_unknown_product', productId: 'prod_1' })
		);
		spy.mockRestore();

		expect(deferred).toHaveLength(0);
		expect(await db.select().from(subscription)).toHaveLength(1);
	});
});

describe('purchases (lifetime)', () => {
	const life = { ...billing, products: { lifetime: 'prod_life' } };

	function purchaseEvent(over: Partial<CreemEvent> = {}) {
		return event({
			type: 'checkout.completed',
			data: {
				order: {
					id: 'order_1',
					product: 'prod_life',
					customer: 'cust_1',
					status: 'paid',
					created_at: '2026-07-14T12:00:00.000Z'
				},
				metadata: { organizationId: orgId }
			},
			...over
		});
	}

	it('entitles an org via a one-time purchase with no expiry, beating an expired subscription', async () => {
		await db.insert(subscription).values({
			id: crypto.randomUUID(),
			organizationId: orgId,
			creemCustomerId: 'cust_1',
			creemSubscriptionId: 'sub_old',
			creemProductId: 'prod_pro',
			status: 'expired',
			currentPeriodEnd: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
			lastEventAt: new Date()
		});

		expect(await applyWebhookEvent(life, purchaseEvent())).toEqual({ status: 'applied' });
		expect((await planForOrg(life, orgId)).id).toBe('lifetime');
	});

	it('never expires: a paid purchase entitles unconditionally', async () => {
		await applyWebhookEvent(life, purchaseEvent());

		const overview = await getBillingOverview(life, { id: owner }, { organizationId: orgId });
		expect(overview.entitled).toBe(true);
		expect(overview.plan.id).toBe('lifetime');
		await expect(requireActiveSubscription(life, orgId)).resolves.toBeTruthy();
	});

	it('is idempotent on creem_order_id across distinct events', async () => {
		expect(await applyWebhookEvent(life, purchaseEvent({ id: 'evt_a' }))).toEqual({
			status: 'applied'
		});
		expect(await applyWebhookEvent(life, purchaseEvent({ id: 'evt_b' }))).toEqual({
			status: 'stale'
		});
		expect(await db.select().from(purchase)).toHaveLength(1);
	});

	it('a refund flips the purchase to refunded and drops entitlement', async () => {
		await applyWebhookEvent(life, purchaseEvent({ id: 'evt_buy' }));
		expect((await planForOrg(life, orgId)).id).toBe('lifetime');

		const refund = purchaseEvent({
			id: 'evt_refund',
			type: 'refund.created',
			data: { order: { id: 'order_1', product: 'prod_life', customer: 'cust_1' } }
		});
		expect(await applyWebhookEvent(life, refund)).toEqual({ status: 'applied' });

		expect(await planForOrg(life, orgId)).toBe(FREE_PLAN);
		expect(await db.select().from(purchase)).toMatchObject([{ status: 'refunded' }]);
	});

	it('emails the lifetime notice to billing managers', async () => {
		const { stub, deferred, sent } = capturing({ lifetime: 'prod_life' });

		await applyWebhookEvent(stub, purchaseEvent());
		await Promise.all(deferred);

		expect(sent.map((mail) => [mail.to, mail.notice])).toEqual([['owner@example.com', 'lifetime']]);
	});

	it('flags an unknown one-time product, persists the row, and sends no email', async () => {
		const { stub, deferred } = capturing();
		const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		expect(await applyWebhookEvent(stub, purchaseEvent())).toEqual({ status: 'applied' });

		expect(spy).toHaveBeenCalledWith(
			expect.objectContaining({ event: 'billing_webhook_unknown_product', productId: 'prod_life' })
		);
		spy.mockRestore();
		expect(deferred).toHaveLength(0);
		expect(await db.select().from(purchase)).toHaveLength(1);
	});
});

describe('signature (HMAC)', () => {
	const secret = 'whsec_test_secret';
	const signed = { ...billing, provider: creemProvider({ ...env, CREEM_WEBHOOK_SECRET: secret }) };
	const body = JSON.stringify({
		id: 'evt_signed',
		eventType: 'subscription.paid',
		created_at: Date.parse('2026-07-14T12:00:00Z'),
		object: {
			id: 'sub_1',
			status: 'active',
			customer: 'cust_1',
			product: 'prod_1',
			metadata: { organizationId: orgId }
		}
	});

	async function sign(payload: string) {
		const encode = (text: string) => new TextEncoder().encode(text);
		const key = await crypto.subtle.importKey(
			'raw',
			encode(secret),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		);
		const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(payload)));
		return Array.from(mac, (byte) => byte.toString(16).padStart(2, '0')).join('');
	}

	it('applies a correctly signed delivery once, then reports the retry as a duplicate', async () => {
		const headers = new Headers({ 'creem-signature': await sign(body) });
		expect(await handleWebhook(signed, body, headers)).toEqual({ status: 'applied' });
		expect(await handleWebhook(signed, body, headers)).toEqual({ status: 'duplicate' });
	});

	it('rejects a forged or missing signature without recording the event', async () => {
		const forged = new Headers({ 'creem-signature': await sign(`${body} `) });
		await expect(handleWebhook(signed, body, forged)).rejects.toMatchObject({
			code: 'unauthorized'
		});
		await expect(handleWebhook(signed, body, new Headers())).rejects.toMatchObject({
			code: 'unauthorized'
		});
		expect(await db.select().from(webhookEvent)).toHaveLength(0);
	});

	it('refuses every delivery while no webhook secret is configured', async () => {
		const unset = { ...billing, provider: creemProvider({ ...env, CREEM_WEBHOOK_SECRET: '' }) };
		await expect(
			handleWebhook(unset, body, new Headers({ 'creem-signature': await sign(body) }))
		).rejects.toMatchObject({ code: 'internal' });
	});
});
