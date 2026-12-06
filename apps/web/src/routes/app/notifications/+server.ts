import {
	latestNotificationId,
	listNotifications,
	markRead
} from '@template/core/notifications/service';
import { actorJson } from '#lib/server/http.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = actorJson(async ({ notifications }, { actor }) => {
	const [list, latestId] = await Promise.all([
		listNotifications(notifications, actor),
		latestNotificationId(notifications, actor)
	]);
	return { notifications: list, latestId };
});

export const POST: RequestHandler = actorJson(async (ctx, { actor, event }) => {
	const body: unknown = await event.request.json().catch(() => ({}));
	await markRead(ctx.notifications, actor, body);
	return { ok: true };
});
