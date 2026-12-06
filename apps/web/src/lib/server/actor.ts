import { error } from '@sveltejs/kit';
import type { Actor } from '@template/core/organizations/domain';

export function actorFromLocals(locals: App.Locals): Actor {
	if (!locals.user) error(401, 'Unauthorized', { code: 'unauthorized' });
	return { id: locals.user.id };
}
