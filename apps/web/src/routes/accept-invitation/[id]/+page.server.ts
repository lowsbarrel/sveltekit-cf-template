import { httpError } from '@template/errors/http';
import { getInvitationPreview } from '@template/core/organizations/service';
import { requireCtx } from '#lib/server/container.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	try {
		const invitation = await getInvitationPreview(requireCtx(locals).organizations, {
			invitationId: params.id
		});
		return {
			invitation,
			viewerEmail: locals.user?.email ?? null
		};
	} catch (e) {
		return httpError(e);
	}
};
