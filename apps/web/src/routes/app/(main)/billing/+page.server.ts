import { redirect } from '@sveltejs/kit';
import {
	cancelSubscription,
	checkout,
	getBillingOverview,
	openBillingPortal,
	syncSubscription
} from '@template/core/billing/service';
import { httpError } from '@template/errors/http';
import { CONSENT_COOKIE, CONSENT_GRANTED } from '#lib/consent.js';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import { formAction } from '#lib/server/form-action.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	try {
		const overview = await getBillingOverview(requireCtx(locals).billing, actorFromLocals(locals), {
			organizationId: locals.session?.activeOrganizationId
		});
		return {
			...overview,
			canceled: url.searchParams.get('canceled') === '1',
			resynced: url.searchParams.get('resynced') === '1'
		};
	} catch (e) {
		return httpError(e);
	}
};

export const actions: Actions = {
	checkout: formAction(async (ctx, { actor, form, event }) => {
		redirect(
			303,
			await checkout(ctx.billing, actor, {
				organizationId: event.locals.session?.activeOrganizationId,
				planId: form.get('plan'),
				successUrl: `${event.url.origin}/app/billing?checkout=success`,
				analytics: event.cookies.get(CONSENT_COOKIE) === CONSENT_GRANTED
			})
		);
	}),
	portal: formAction(async (ctx, { actor, event }) => {
		redirect(
			303,
			await openBillingPortal(ctx.billing, actor, {
				organizationId: event.locals.session?.activeOrganizationId
			})
		);
	}),
	cancel: formAction(async (ctx, { actor, event }) => {
		await cancelSubscription(ctx.billing, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			analytics: event.cookies.get(CONSENT_COOKIE) === CONSENT_GRANTED
		});
		redirect(303, '/app/billing?canceled=1');
	}),
	resync: formAction(async (ctx, { actor, event }) => {
		await syncSubscription(ctx.billing, actor, {
			organizationId: event.locals.session?.activeOrganizationId
		});
		redirect(303, '/app/billing?resynced=1');
	})
};
