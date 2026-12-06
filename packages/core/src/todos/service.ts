import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import { requireWithinLimit } from '../billing/service';
import type { Actor } from '../organizations/domain';
import type { Todo } from './domain';
import type { TodoPorts } from './ports';
import { addTodoInput, setTodoDoneInput } from './validation';

export function listTodos(ports: TodoPorts, actor: Actor): Promise<Todo[]> {
	return ports.todos.list(actor.id);
}

export async function addTodo(ports: TodoPorts, actor: Actor, input: unknown): Promise<Todo> {
	const { organizationId, title } = parse(addTodoInput, input);
	await requireWithinLimit(
		ports.billing,
		organizationId,
		'maxTodos',
		await ports.todos.count(actor.id)
	);
	return ports.todos.add(actor.id, title);
}

export async function setTodoDone(ports: TodoPorts, actor: Actor, input: unknown): Promise<Todo> {
	const { id, done } = parse(setTodoDoneInput, input);
	const updated = await ports.todos.setDone(actor.id, id, done);
	if (!updated) throw new AppError('not_found', 'Todo not found');
	return updated;
}
