import { error, redirect } from '@sveltejs/kit';
import { httpError } from '@template/errors/http';
import { listUserOrgs, setActiveOrganization } from '@template/core/organizations/service';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent, locals, url }) => {
	const { user } = await parent();
	if (!user.onboardedAt) redirect(302, '/app/onboarding');

	const { organizations } = requireCtx(locals);
	const actor = actorFromLocals(locals);
	try {
		const orgs = await listUserOrgs(organizations, actor);
		const [first] = orgs;
		if (!first) error(404, 'No organization', { code: 'not_found' });

		const active = orgs.find((o) => o.id === locals.session?.activeOrganizationId);
		if (!active) {
			const sessionId = locals.session?.id;
			if (sessionId)
				await setActiveOrganization(organizations, actor, {
					sessionId,
					organizationId: first.id
				});
			redirect(303, url.pathname + url.search);
		}

		return { org: { id: active.id, name: active.name, role: active.role }, orgs };
	} catch (e) {
		return httpError(e);
	}
};
