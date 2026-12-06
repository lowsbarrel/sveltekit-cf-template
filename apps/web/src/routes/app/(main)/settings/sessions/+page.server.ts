import {
	listUserSessions,
	revokeOtherSessions,
	revokeSession
} from '@template/core/accounts/service';
import { formAction } from '#lib/server/form-action.js';
import { actorLoad } from '#lib/server/http.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor, event }) => ({
	sessions: await listUserSessions(ctx.accounts, actor),
	currentSessionId: event.locals.session?.id ?? null
}));

export const actions: Actions = {
	revoke: formAction(async (ctx, { actor, form, event }) => {
		await revokeSession(ctx.accounts, actor, {
			id: form.get('id'),
			currentSessionId: event.locals.session?.id
		});
		return { revoked: true };
	}),
	revokeOthers: formAction(async (ctx, { actor, event }) => {
		await revokeOtherSessions(ctx.accounts, actor, {
			currentSessionId: event.locals.session?.id
		});
		return { revoked: true };
	})
};
