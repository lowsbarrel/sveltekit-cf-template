import { mintRealtimeToken } from '@template/core/realtime/service';
import { httpError } from '@template/errors/http';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	const actor = actorFromLocals(locals);
	const body = (await request.json().catch(() => null)) as { room?: unknown } | null;
	try {
		const minted = await mintRealtimeToken(requireCtx(locals).realtime, actor, {
			organizationId: locals.session?.activeOrganizationId,
			room: body?.room
		});
		return Response.json(minted);
	} catch (e) {
		return httpError(e);
	}
};
