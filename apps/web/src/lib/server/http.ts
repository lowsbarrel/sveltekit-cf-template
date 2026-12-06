import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Actor } from '@template/core/organizations/domain';
import { httpError } from '@template/errors/http';
import { actorFromLocals } from './actor';
import { requireCtx, type Ctx } from './container';

type Run<E, T> = (ctx: Ctx, input: { actor: Actor; event: E }) => Promise<T>;

export function actorLoad<E extends { locals: App.Locals }, T>(run: Run<E, T>) {
	return async (event: E) => {
		if (!event.locals.user) redirect(302, '/login');
		try {
			return await run(requireCtx(event.locals), { actor: actorFromLocals(event.locals), event });
		} catch (e) {
			return httpError(e);
		}
	};
}

export function actorJson<E extends RequestEvent, T>(run: Run<E, T>) {
	return async (event: E) => {
		try {
			return Response.json(
				await run(requireCtx(event.locals), { actor: actorFromLocals(event.locals), event })
			);
		} catch (e) {
			return httpError(e);
		}
	};
}

export function activeOrganizationId(locals: App.Locals): string {
	const organizationId = locals.session?.activeOrganizationId;
	if (!organizationId) error(404, 'No active organization', { code: 'not_found' });
	return organizationId;
}
