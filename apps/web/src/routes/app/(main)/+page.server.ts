import { addTodo, listTodos, setTodoDone } from '@template/core/todos/service';
import * as m from '#lib/paraglide/messages.js';
import { formAction } from '#lib/server/form-action.js';
import { actorLoad } from '#lib/server/http.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor }) => ({
	todos: await listTodos(ctx.todos, actor)
}));

export const actions: Actions = {
	add: formAction(async (ctx, { actor, form, event }) => {
		await addTodo(ctx.todos, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			title: form.get('title')
		});
		return { message: m.todo_added() };
	}),
	toggle: formAction((ctx, { actor, form }) =>
		setTodoDone(ctx.todos, actor, { id: form.get('id'), done: form.get('done') })
	)
};
