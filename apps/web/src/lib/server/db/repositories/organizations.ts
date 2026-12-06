import type { OrganizationRepository } from '@template/core/organizations/ports';
import { and, eq, gt } from 'drizzle-orm';
import type { Db } from '../client';
import { invitation, member, organization, session, user } from '../schema';

const ORGANIZATION = { id: organization.id, name: organization.name, slug: organization.slug };

export function organizationRepository(db: Db): OrganizationRepository {
	return {
		async findMember(organizationId, userId) {
			const [found] = await db
				.select({
					id: member.id,
					organizationId: member.organizationId,
					userId: member.userId,
					role: member.role
				})
				.from(member)
				.where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
			return found ?? null;
		},
		async findById(id) {
			const [found] = await db
				.select(ORGANIZATION)
				.from(organization)
				.where(eq(organization.id, id));
			return found ?? null;
		},
		listForUser(userId) {
			return db
				.select({ id: organization.id, name: organization.name, role: member.role })
				.from(member)
				.innerJoin(organization, eq(member.organizationId, organization.id))
				.where(eq(member.userId, userId))
				.orderBy(organization.name);
		},
		listMembers(organizationId) {
			return db
				.select({
					memberId: member.id,
					userId: member.userId,
					role: member.role,
					name: user.name,
					email: user.email,
					image: user.image,
					joinedAt: member.createdAt
				})
				.from(member)
				.innerJoin(user, eq(member.userId, user.id))
				.where(eq(member.organizationId, organizationId))
				.orderBy(member.createdAt);
		},
		listPendingInvitations(organizationId) {
			return db
				.select({
					id: invitation.id,
					email: invitation.email,
					role: invitation.role,
					expiresAt: invitation.expiresAt
				})
				.from(invitation)
				.where(
					and(
						eq(invitation.organizationId, organizationId),
						eq(invitation.status, 'pending'),
						gt(invitation.expiresAt, new Date())
					)
				);
		},
		async findInvitation(id) {
			const [found] = await db
				.select({
					id: invitation.id,
					orgId: invitation.organizationId,
					email: invitation.email,
					role: invitation.role,
					status: invitation.status,
					expiresAt: invitation.expiresAt,
					orgName: organization.name,
					inviterName: user.name
				})
				.from(invitation)
				.innerJoin(organization, eq(invitation.organizationId, organization.id))
				.innerJoin(user, eq(invitation.inviterId, user.id))
				.where(eq(invitation.id, id));
			return found ?? null;
		},
		async rename(id, name) {
			const [updated] = await db
				.update(organization)
				.set({ name })
				.where(eq(organization.id, id))
				.returning(ORGANIZATION);
			return updated ?? null;
		},
		async setActiveOrganization(sessionId, organizationId) {
			await db
				.update(session)
				.set({ activeOrganizationId: organizationId })
				.where(eq(session.id, sessionId));
		}
	};
}
