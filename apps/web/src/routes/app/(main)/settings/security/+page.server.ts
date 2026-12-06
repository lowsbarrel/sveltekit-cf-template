import {
	deletePasskey,
	hasPasswordCredential,
	listUserPasskeys
} from '@template/core/accounts/service';
import { formAction } from '#lib/server/form-action.js';
import { actorLoad } from '#lib/server/http.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async ({ accounts }, { actor }) => {
	const [hasPassword, passkeys] = await Promise.all([
		hasPasswordCredential(accounts, actor),
		listUserPasskeys(accounts, actor)
	]);
	return { hasPassword, passkeys };
});

export const actions: Actions = {
	deletePasskey: formAction(async (ctx, { actor, form }) => {
		await deletePasskey(ctx.accounts, actor, { id: form.get('id') });
		return { deleted: true };
	})
};
