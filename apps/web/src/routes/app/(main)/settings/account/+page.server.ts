import { hasPasswordCredential } from '@template/core/accounts/service';
import { actorLoad } from '#lib/server/http.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor }) => ({
	hasPassword: await hasPasswordCredential(ctx.accounts, actor)
}));
