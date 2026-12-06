import { inbox, markRead } from '@template/core/notifications/service';
import { actorJson } from '#lib/server/http.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = actorJson(({ notifications }, { actor }) =>
	inbox(notifications, actor)
);

export const POST: RequestHandler = actorJson(async (ctx, { actor, event }) => {
	const body: unknown = await event.request.json().catch(() => ({}));
	await markRead(ctx.notifications, actor, body);
	return { ok: true };
});
