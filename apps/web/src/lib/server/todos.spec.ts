import { env } from 'cloudflare:workers';
import { FREE_PLAN } from '@template/core/billing/domain';
import type { Actor } from '@template/core/organizations/domain';
import { addTodo, listTodos, setTodoDone } from '@template/core/todos/service';
import { beforeEach, describe, expect, it } from 'vitest';
import { member, organization, user } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);
const todos = ports.todos;
const organizationId = 'org-todos';
let actor: Actor;
let other: Actor;

beforeEach(async () => {
	actor = { id: crypto.randomUUID() };
	other = { id: crypto.randomUUID() };
	await db.insert(user).values([
		{ id: actor.id, name: 'Ada', email: 'ada@example.com' },
		{ id: other.id, name: 'Grace', email: 'grace@example.com' }
	]);
	await db.insert(organization).values({ id: organizationId, name: 'Todos', slug: 'todos' });
	await db
		.insert(member)
		.values({ id: crypto.randomUUID(), organizationId, userId: actor.id, role: 'owner' });
});

describe('todos service', () => {
	it('adds and lists todos', async () => {
		const created = await addTodo(todos, actor, { organizationId, title: 'Ship the template' });
		expect(created.done).toBe(false);

		const listed = await listTodos(todos, actor);
		expect(listed).toHaveLength(1);
		expect(listed[0]?.title).toBe('Ship the template');
	});

	it('scopes todos to their owner', async () => {
		await addTodo(todos, actor, { organizationId, title: 'Mine' });
		expect(await listTodos(todos, other)).toHaveLength(0);
	});

	it('toggles completion only for the owner', async () => {
		const created = await addTodo(todos, actor, { organizationId, title: 'Toggle me' });
		await expect(setTodoDone(todos, other, { id: created.id, done: true })).rejects.toMatchObject({
			code: 'not_found'
		});

		const updated = await setTodoDone(todos, actor, { id: String(created.id), done: 'true' });
		expect(updated.done).toBe(true);
	});

	it('refuses an org the actor does not belong to', async () => {
		await expect(addTodo(todos, other, { organizationId, title: 'Nope' })).rejects.toMatchObject({
			code: 'forbidden'
		});
	});

	it('enforces the free plan quota on the locked path', async () => {
		const limit = Number(FREE_PLAN.limits.maxTodos);
		for (let i = 0; i < limit; i++) {
			await addTodo(todos, actor, { organizationId, title: `todo ${i}` });
		}
		await expect(
			addTodo(todos, actor, { organizationId, title: 'One too many' })
		).rejects.toMatchObject({ code: 'limit_reached' });
	});

	it('rejects a blank title', async () => {
		await expect(addTodo(todos, actor, { organizationId, title: '   ' })).rejects.toMatchObject({
			code: 'invalid'
		});
	});
});
