import { env } from 'cloudflare:workers';
import { FREE_PLAN } from '@template/core/billing/domain';
import {
	cancelSubscription,
	checkout,
	getBillingOverview,
	openBillingPortal,
	planForOrg,
	requireActiveSubscription,
	requireWithinLimit,
	syncSubscription
} from '@template/core/billing/service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, orgId, ports, seedBillingOrg } from '../../../tests/billing-fixtures';
import { creemProvider } from './adapters/creem';
import { purchase, subscription } from './db/schema';

const billing = ports.billing;
let owner: string;
let plain: string;

beforeEach(async () => {
	({ owner, plain } = await seedBillingOrg());
});

describe('entitlement', () => {
	it('refuses an org with no subscription', async () => {
		await expect(requireActiveSubscription(billing, orgId)).rejects.toMatchObject({
			code: 'forbidden'
		});
	});

	it('is free until subscribed, and enforces the free plan quota', async () => {
		expect(await planForOrg(billing, orgId)).toBe(FREE_PLAN);
		const quota = Number(FREE_PLAN.limits.maxTodos);

		await requireWithinLimit(billing, orgId, 'maxTodos', quota - 1);
		await expect(requireWithinLimit(billing, orgId, 'maxTodos', quota)).rejects.toMatchObject({
			code: 'limit_reached'
		});
	});

	it('resolves a purchase-only (lifetime) org onto its paid plan', async () => {
		await db.insert(purchase).values({
			id: crypto.randomUUID(),
			organizationId: orgId,
			creemOrderId: 'order_life',
			creemCustomerId: 'cust_life',
			creemProductId: 'prod_life',
			status: 'paid',
			purchasedAt: new Date()
		});

		expect((await planForOrg({ ...billing, products: {} }, orgId)).id).toBe('free');
		expect((await planForOrg({ ...billing, products: { lifetime: 'prod_life' } }, orgId)).id).toBe(
			'lifetime'
		);
	});
});

describe('checkout', () => {
	it('rejects a plan with no product id as a client error', async () => {
		await expect(
			checkout(
				{ ...billing, products: {} },
				{ id: owner },
				{ organizationId: orgId, planId: 'pro', successUrl: 'https://app.test/app/billing' }
			)
		).rejects.toMatchObject({ code: 'invalid' });
	});

	it('refuses a second checkout when the org already has a paid plan', async () => {
		await db.insert(subscription).values({
			id: crypto.randomUUID(),
			organizationId: orgId,
			creemCustomerId: 'cust_1',
			creemSubscriptionId: 'sub_current',
			creemProductId: 'prod_pro',
			status: 'active',
			currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
			lastEventAt: new Date()
		});

		await expect(
			checkout(
				{ ...billing, products: { pro: 'prod_pro' } },
				{ id: owner },
				{
					organizationId: orgId,
					planId: 'pro',
					successUrl: 'https://app.test/app/billing?checkout=success'
				}
			)
		).rejects.toMatchObject({ code: 'conflict' });
	});
});

describe('provider failures', () => {
	afterEach(() => vi.restoreAllMocks());

	it('turns a Creem rejection into an unavailable AppError on every call', async () => {
		vi.spyOn(globalThis, 'fetch').mockResolvedValue(
			Response.json({ message: 'Invalid API key' }, { status: 401 })
		);
		const failing = {
			...billing,
			products: { pro: 'prod_pro' },
			provider: creemProvider({ ...env, CREEM_API_KEY: 'creem_test_invalid' })
		};
		const owned = { organizationId: orgId };
		const unavailable = { code: 'unavailable', message: 'Could not reach Creem' };

		await expect(
			checkout(failing, { id: owner }, { ...owned, planId: 'pro', successUrl: 'https://app.test' })
		).rejects.toMatchObject(unavailable);

		await db.insert(subscription).values({
			id: crypto.randomUUID(),
			organizationId: orgId,
			creemCustomerId: 'cust_1',
			creemSubscriptionId: 'sub_1',
			creemProductId: 'prod_pro',
			status: 'active',
			lastEventAt: new Date()
		});
		await expect(openBillingPortal(failing, { id: owner }, owned)).rejects.toMatchObject(
			unavailable
		);
		await expect(cancelSubscription(failing, { id: owner }, owned)).rejects.toMatchObject(
			unavailable
		);
		await expect(syncSubscription(failing, { id: owner }, owned)).rejects.toMatchObject(
			unavailable
		);
	});
});

describe('authorization', () => {
	it('lets any member read the plan but only admins manage it', async () => {
		const asOwner = await getBillingOverview(billing, { id: owner }, { organizationId: orgId });
		expect(asOwner.canManage).toBe(true);

		const asMember = await getBillingOverview(billing, { id: plain }, { organizationId: orgId });
		expect(asMember.canManage).toBe(false);
	});

	it('stops a plain member opening the billing portal', async () => {
		await expect(
			openBillingPortal(billing, { id: plain }, { organizationId: orgId })
		).rejects.toMatchObject({ code: 'forbidden' });
	});

	it('stops a plain member canceling the subscription', async () => {
		await expect(
			cancelSubscription(billing, { id: plain }, { organizationId: orgId })
		).rejects.toMatchObject({ code: 'forbidden' });
	});

	it('stops a plain member resyncing the subscription', async () => {
		await expect(
			syncSubscription(billing, { id: plain }, { organizationId: orgId })
		).rejects.toMatchObject({ code: 'forbidden' });
	});
});
