import { failFrom } from '@template/errors/http';
import type { Actor } from '@template/core/organizations/domain';
import type { RequestEvent } from '@sveltejs/kit';
import { actorFromLocals } from './actor';
import { requireCtx, type Ctx } from './container';

// A use case that returns nothing answers `{ ok: true }`; whatever it returns otherwise goes back as is.
export function formAction<E extends RequestEvent, T>(
	run: (ctx: Ctx, input: { actor: Actor; form: FormData; event: E }) => Promise<T | undefined>
) {
	return async (event: E) => {
		const actor = actorFromLocals(event.locals);
		const ctx = requireCtx(event.locals);
		try {
			const form = await event.request.formData();
			return (await run(ctx, { actor, form, event })) ?? { ok: true as const };
		} catch (e) {
			return failFrom(e);
		}
	};
}
