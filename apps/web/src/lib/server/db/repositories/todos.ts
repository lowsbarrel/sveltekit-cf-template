import type { TodoRepository } from '@template/core/todos/ports';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { AppError } from '@template/errors/app-error';
import type { Db } from '../client';
import { todo } from '../schema';

const TODO = { id: todo.id, title: todo.title, done: todo.done };

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export function todoRepository(db: Db | Tx): TodoRepository {
	return {
		lockedForUser(userId, run) {
			return db.transaction(async (tx) => {
				await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
				return run(todoRepository(tx));
			});
		},
		list(userId) {
			return db.select(TODO).from(todo).where(eq(todo.userId, userId)).orderBy(desc(todo.id));
		},
		async count(userId) {
			const [row] = await db.select({ value: count() }).from(todo).where(eq(todo.userId, userId));
			return row?.value ?? 0;
		},
		async add(userId, title) {
			const [created] = await db.insert(todo).values({ title, userId }).returning(TODO);
			if (!created) throw new AppError('internal', 'insert returned no row');
			return created;
		},
		async setDone(userId, id, done) {
			const [updated] = await db
				.update(todo)
				.set({ done })
				.where(and(eq(todo.id, id), eq(todo.userId, userId)))
				.returning(TODO);
			return updated ?? null;
		}
	};
}
