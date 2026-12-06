import type { Actor } from '@template/core/organizations/domain';
import { env } from 'cloudflare:workers';
import { user } from '../src/lib/server/db/schema';
import { buildPorts } from '../src/lib/server/ports';

export const { db, ports } = buildPorts(env);

export async function seedUsers(people: [name: string, email: string][]): Promise<Actor[]> {
	const rows = await db
		.insert(user)
		.values(people.map(([name, email]) => ({ id: crypto.randomUUID(), name, email })))
		.returning();
	return rows.map((r) => ({ id: r.id }));
}
