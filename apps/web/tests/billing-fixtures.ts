import { env } from 'cloudflare:workers';
import { buildPorts } from '../src/lib/server/ports';
import { member, organization, user } from '../src/lib/server/db/schema';

export const { db, ports } = buildPorts(env);

export const orgId = 'org-1';

export async function seedBillingOrg() {
	const rows = await db
		.insert(user)
		.values(
			['owner', 'member'].map((name) => ({
				id: crypto.randomUUID(),
				name,
				email: `${name}@example.com`
			}))
		)
		.returning();
	const [owner, plain] = rows.map((r) => r.id) as [string, string];
	await db.insert(organization).values({ id: orgId, name: 'Acme', slug: 'acme' });
	await db.insert(member).values([
		{ id: crypto.randomUUID(), organizationId: orgId, userId: owner, role: 'owner' },
		{ id: crypto.randomUUID(), organizationId: orgId, userId: plain, role: 'member' }
	]);
	return { owner, plain };
}
