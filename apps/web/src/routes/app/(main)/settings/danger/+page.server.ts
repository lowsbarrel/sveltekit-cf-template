import { ownsEntitledOrg } from '@template/core/accounts/service';
import { actorLoad } from '#lib/server/http.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor }) => ({
	blocked: await ownsEntitledOrg(ctx.accounts, actor)
}));
