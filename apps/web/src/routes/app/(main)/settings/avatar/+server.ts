import { avatarUploadTarget, confirmAvatarUpload } from '@template/core/accounts/service';
import { actorJson } from '#lib/server/http.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = actorJson(async (ctx, { actor, event }) => {
	const body: unknown = await event.request.json().catch(() => ({}));
	return avatarUploadTarget(ctx.accounts, actor, body);
});

export const PUT: RequestHandler = actorJson((ctx, { actor }) =>
	confirmAvatarUpload(ctx.accounts, actor)
);
