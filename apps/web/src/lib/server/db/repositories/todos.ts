import type { TodoRepository } from '@template/core/todos/ports';
import { and, count, desc, eq } from 'drizzle-orm';
import { AppError } from '@template/errors/app-error';
import type { Db } from '../client';
import { todo } from '../schema';

const TODO = { id: todo.id, title: todo.title, done: todo.done };

export function todoRepository(db: Db): TodoRepository {
	return {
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
