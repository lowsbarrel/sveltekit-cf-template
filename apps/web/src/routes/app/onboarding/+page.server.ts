import { error, redirect } from '@sveltejs/kit';
import { completeOnboarding, uploadEnabled } from '@template/core/accounts/service';
import { checkoutIfOffered, getCatalog } from '@template/core/billing/service';
import { requireCtx } from '#lib/server/container.js';
import { httpError } from '@template/errors/http';
import { CONSENT_COOKIE, CONSENT_GRANTED } from '#lib/consent.js';
import { orgContext } from '@template/core/organizations/service';
import type { Actions, PageServerLoad } from './$types';

function context(locals: App.Locals) {
	const user = locals.user;
	if (!user) redirect(302, '/login');
	const orgId = locals.session?.activeOrganizationId;
	if (!orgId) error(404, 'No active organization', { code: 'not_found' });
	return { actor: { id: user.id }, orgId, onboardedAt: user.onboardedAt };
}

export const load: PageServerLoad = async ({ locals }) => {
	const { actor, orgId, onboardedAt } = context(locals);
	if (onboardedAt) redirect(302, '/app');
	try {
		const ctx = requireCtx(locals);
		const org = await orgContext(ctx.organizations, actor, { organizationId: orgId });
		const catalog = getCatalog(ctx.billing);
		return {
			org,
			uploadEnabled: uploadEnabled(ctx.accounts),
			plans: catalog.plans,
			billingConfigured: catalog.configured
		};
	} catch (e) {
		return httpError(e);
	}
};

export const actions: Actions = {
	finish: async ({ request, locals, url, cookies }) => {
		const { actor, orgId } = context(locals);
		const ctx = requireCtx(locals);
		const planId = (await request.formData()).get('plan') ?? '';

		let checkoutUrl: string | null;
		try {
			await completeOnboarding(ctx.accounts, actor);
			checkoutUrl = await checkoutIfOffered(ctx.billing, actor, {
				organizationId: orgId,
				planId,
				successUrl: `${url.origin}/app/billing?checkout=success`,
				analytics: cookies.get(CONSENT_COOKIE) === CONSENT_GRANTED
			});
		} catch (e) {
			return httpError(e);
		}
		return redirect(303, checkoutUrl ?? '/app');
	}
};
