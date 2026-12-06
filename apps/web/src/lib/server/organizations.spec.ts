import { env } from 'cloudflare:workers';
import {
	getInvitationPreview,
	listTeam,
	listUserOrgs,
	orgContext,
	renameOrganization,
	requireMember,
	setActiveOrganization
} from '@template/core/organizations/service';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { invitation, member, organization, session, user } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);
const orgs = ports.organizations;

let owner: string;
let admin: string;
let plain: string;
let outsider: string;
const organizationId = 'org-1';

beforeEach(async () => {
	const rows = await db
		.insert(user)
		.values(
			['owner', 'admin', 'member', 'outsider'].map((name) => ({
				id: crypto.randomUUID(),
				name,
				email: `${name}@example.com`
			}))
		)
		.returning();
	[owner, admin, plain, outsider] = rows.map((r) => r.id) as [string, string, string, string];
	await db.insert(organization).values({ id: organizationId, name: 'Acme', slug: 'acme' });
	await db.insert(member).values([
		{ id: crypto.randomUUID(), organizationId, userId: owner, role: 'owner' },
		{ id: crypto.randomUUID(), organizationId, userId: admin, role: 'admin' },
		{ id: crypto.randomUUID(), organizationId, userId: plain, role: 'member' }
	]);
});

describe('organizations', () => {
	it('rejects non-members outright', async () => {
		await expect(requireMember(orgs, { id: outsider }, organizationId)).rejects.toMatchObject({
			code: 'forbidden'
		});
		await expect(listTeam(orgs, { id: outsider }, { organizationId })).rejects.toMatchObject({
			code: 'forbidden'
		});
	});

	it('lets admins rename, but not members, and validates the name', async () => {
		const renamed = await renameOrganization(orgs, { id: admin }, { organizationId, name: 'Corp' });
		expect(renamed).toEqual({ id: organizationId, name: 'Corp', slug: 'acme' });

		await expect(
			renameOrganization(orgs, { id: plain }, { organizationId, name: 'Nope' })
		).rejects.toMatchObject({ code: 'forbidden' });
		await expect(
			renameOrganization(orgs, { id: admin }, { organizationId, name: ' ' })
		).rejects.toHaveProperty('fields.name');
	});

	it('reads the context, the user orgs and the team of a member', async () => {
		expect(await orgContext(orgs, { id: plain }, { organizationId })).toEqual({
			id: organizationId,
			name: 'Acme',
			slug: 'acme',
			role: 'member'
		});
		expect(await listUserOrgs(orgs, { id: owner })).toEqual([
			{ id: organizationId, name: 'Acme', role: 'owner' }
		]);
		const team = await listTeam(orgs, { id: plain }, { organizationId });
		expect(team.members.map((m) => m.role).toSorted()).toEqual(['admin', 'member', 'owner']);
		expect(team.invites).toEqual([]);
	});

	it('sets the active organization only for a member', async () => {
		const sessionId = crypto.randomUUID();
		await db.insert(session).values({
			id: sessionId,
			token: sessionId,
			userId: outsider,
			expiresAt: new Date(Date.now() + 60_000)
		});
		await expect(
			setActiveOrganization(orgs, { id: outsider }, { sessionId, organizationId })
		).rejects.toMatchObject({ code: 'forbidden' });

		await db.update(session).set({ userId: plain }).where(eq(session.id, sessionId));
		await setActiveOrganization(orgs, { id: plain }, { sessionId, organizationId });
		const [row] = await db.select().from(session).where(eq(session.id, sessionId));
		expect(row?.activeOrganizationId).toBe(organizationId);
	});

	it('previews only pending, unexpired invitations', async () => {
		const open = crypto.randomUUID();
		const expired = crypto.randomUUID();
		await db.insert(invitation).values([
			{
				id: open,
				organizationId,
				email: 'new@example.com',
				inviterId: owner,
				expiresAt: new Date(Date.now() + 60_000)
			},
			{
				id: expired,
				organizationId,
				email: 'late@example.com',
				inviterId: owner,
				expiresAt: new Date(Date.now() - 60_000)
			}
		]);
		expect(await getInvitationPreview(orgs, { invitationId: open })).toMatchObject({
			orgName: 'Acme',
			inviterName: 'owner',
			email: 'new@example.com'
		});
		expect(await getInvitationPreview(orgs, { invitationId: expired })).toBeNull();
		expect(await getInvitationPreview(orgs, { invitationId: 'missing' })).toBeNull();
	});

	it('lists only unexpired pending invitations', async () => {
		const invite = { organizationId, role: 'member', status: 'pending', inviterId: owner };
		await db.insert(invitation).values([
			{
				...invite,
				id: 'inv-live',
				email: 'live@example.com',
				expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
			},
			{
				...invite,
				id: 'inv-dead',
				email: 'dead@example.com',
				expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000)
			}
		]);

		const { invites } = await listTeam(orgs, { id: owner }, { organizationId });
		expect(invites.map((i) => i.id)).toEqual(['inv-live']);
	});
});
