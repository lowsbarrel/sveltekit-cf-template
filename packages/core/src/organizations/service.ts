import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import {
	can,
	isOpen,
	type Actor,
	type Invitation,
	type Member,
	type Organization,
	type PendingInvitation,
	type PermissionRequest,
	type TeamMember,
	type UserOrganization
} from './domain';
import type { OrganizationPorts } from './ports';
import {
	invitationInput,
	organizationInput,
	renameOrganizationInput,
	setActiveOrganizationInput
} from './validation';

export async function requireMember(
	ports: OrganizationPorts,
	actor: Actor,
	organizationId: string
): Promise<Member> {
	const found = await ports.organizations.findMember(organizationId, actor.id);
	if (!found) throw new AppError('forbidden', 'Not a member of this organization');
	return found;
}

export async function requirePermission(
	ports: OrganizationPorts,
	actor: Actor,
	organizationId: string,
	request: PermissionRequest
): Promise<Member> {
	const found = await requireMember(ports, actor, organizationId);
	if (!can(found.role, request)) {
		throw new AppError('forbidden', 'Missing permission for this action');
	}
	return found;
}

export async function orgContext(
	ports: OrganizationPorts,
	actor: Actor,
	input: unknown
): Promise<Organization & { role: string }> {
	const { organizationId } = parse(organizationInput, input);
	const membership = await requireMember(ports, actor, organizationId);
	const org = await ports.organizations.findById(organizationId);
	if (!org) throw new AppError('not_found', 'Organization not found');
	return { ...org, role: membership.role };
}

export function listUserOrgs(ports: OrganizationPorts, actor: Actor): Promise<UserOrganization[]> {
	return ports.organizations.listForUser(actor.id);
}

export async function setActiveOrganization(
	ports: OrganizationPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { sessionId, organizationId } = parse(setActiveOrganizationInput, input);
	await requireMember(ports, actor, organizationId);
	await ports.organizations.setActiveOrganization(sessionId, organizationId);
}

export async function listTeam(
	ports: OrganizationPorts,
	actor: Actor,
	input: unknown
): Promise<{ members: TeamMember[]; invites: PendingInvitation[] }> {
	const { organizationId } = parse(organizationInput, input);
	await requireMember(ports, actor, organizationId);
	const [members, invites] = await Promise.all([
		ports.organizations.listMembers(organizationId),
		ports.organizations.listPendingInvitations(organizationId)
	]);
	return { members, invites };
}

export async function getInvitationPreview(
	ports: OrganizationPorts,
	input: unknown
): Promise<Invitation | null> {
	const { invitationId } = parse(invitationInput, input);
	const invitation = await ports.organizations.findInvitation(invitationId);
	return invitation && isOpen(invitation, new Date()) ? invitation : null;
}

export async function renameOrganization(
	ports: OrganizationPorts,
	actor: Actor,
	input: unknown
): Promise<Organization> {
	const { organizationId, name } = parse(renameOrganizationInput, input);
	await requirePermission(ports, actor, organizationId, { organization: ['update'] });
	const updated = await ports.organizations.rename(organizationId, name);
	if (!updated) throw new AppError('not_found', 'Organization not found');
	return updated;
}
