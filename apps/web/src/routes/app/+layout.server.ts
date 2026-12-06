import { redirect } from '@sveltejs/kit';
import { resolveFlags } from '@template/core/flags/service';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/login');
	const flags = await resolveFlags(requireCtx(locals).flags, actorFromLocals(locals));
	return { user: locals.user, flags };
};
