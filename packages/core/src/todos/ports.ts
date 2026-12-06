import type { BillingPorts } from '../billing/ports';
import type { Todo } from './domain';

export interface TodoRepository {
	list(userId: string): Promise<Todo[]>;
	count(userId: string): Promise<number>;
	add(userId: string, title: string): Promise<Todo>;
	setDone(userId: string, id: number, done: boolean): Promise<Todo | null>;
}

export interface TodoPorts {
	todos: TodoRepository;
	billing: BillingPorts;
}
