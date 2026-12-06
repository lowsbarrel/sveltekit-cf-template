import { latestNotificationId, notificationsSince } from '@template/core/notifications/service';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import { sseResponse } from '#lib/server/sse.js';
import type { RequestHandler } from './$types';

const POLL_MS = 2500;
const STREAM_MAX_MS = 5 * 60_000;

export const GET: RequestHandler = async ({ locals, url, request }) => {
	const actor = actorFromLocals(locals);
	const { notifications } = requireCtx(locals);

	const lastEventId = request.headers.get('last-event-id');
	const sinceParam = url.searchParams.get('since');
	let cursor = lastEventId ? Number(lastEventId) : sinceParam ? Number(sinceParam) : NaN;
	if (Number.isNaN(cursor)) cursor = await latestNotificationId(notifications, actor);

	return sseResponse(
		async (send, open) => {
			for (let elapsed = 0; elapsed < STREAM_MAX_MS && open(); elapsed += POLL_MS) {
				for (const n of await notificationsSince(notifications, actor, { sinceId: cursor })) {
					send({ id: n.id, data: n });
					cursor = n.id;
				}
				const { promise, resolve } = Promise.withResolvers();
				setTimeout(resolve, POLL_MS);
				await promise;
			}
		},
		{ event: 'notifications_stream', fields: { userId: actor.id } }
	);
};
