import type {
	Invitation,
	Member,
	Organization,
	PendingInvitation,
	TeamMember,
	UserOrganization
} from './domain';

export interface OrganizationRepository {
	findMember(organizationId: string, userId: string): Promise<Member | null>;
	findById(id: string): Promise<Organization | null>;
	listForUser(userId: string): Promise<UserOrganization[]>;
	listMembers(organizationId: string): Promise<TeamMember[]>;
	listPendingInvitations(organizationId: string): Promise<PendingInvitation[]>;
	findInvitation(id: string): Promise<Invitation | null>;
	rename(id: string, name: string): Promise<Organization | null>;
	setActiveOrganization(sessionId: string, organizationId: string): Promise<void>;
}

export interface OrganizationPorts {
	organizations: OrganizationRepository;
}
