import { listTeam } from '@template/core/organizations/service';
import { activeOrganizationId, actorLoad } from '#lib/server/http.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad((ctx, { actor, event }) =>
	listTeam(ctx.organizations, actor, { organizationId: activeOrganizationId(event.locals) })
);
