import type { BillingPorts } from '../billing/ports';
import type { OrganizationPorts } from '../organizations/ports';
import type { Todo } from './domain';

export interface TodoRepository {
	list(userId: string): Promise<Todo[]>;
	count(userId: string): Promise<number>;
	add(userId: string, title: string): Promise<Todo>;
	setDone(userId: string, id: number, done: boolean): Promise<Todo | null>;
	lockedForUser<T>(userId: string, run: (tx: TodoRepository) => Promise<T>): Promise<T>;
}

export interface TodoPorts {
	todos: TodoRepository;
	billing: BillingPorts;
	organizations: OrganizationPorts;
}
