import { createNote, deleteNote, listNotes } from '@template/core/notes/service';
import * as m from '#lib/paraglide/messages.js';
import { formAction } from '#lib/server/form-action.js';
import { activeOrganizationId, actorLoad } from '#lib/server/http.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor, event }) => {
	const organizationId = activeOrganizationId(event.locals);
	event.depends('app:notes');
	return { notes: await listNotes(ctx.notes, actor, { organizationId }) };
});

export const actions: Actions = {
	create: formAction(async (ctx, { actor, form, event }) => {
		await createNote(ctx.notes, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			title: form.get('title'),
			body: form.get('body')
		});
		return { message: m.note_added() };
	}),
	delete: formAction((ctx, { actor, form, event }) =>
		deleteNote(ctx.notes, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			id: form.get('id')
		})
	)
};
