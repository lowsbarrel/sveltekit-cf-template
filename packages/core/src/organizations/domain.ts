export interface Actor {
	id: string;
}

export const STATEMENTS = {
	organization: ['update', 'delete'],
	member: ['create', 'update', 'delete'],
	invitation: ['create', 'cancel'],
	team: ['create', 'update', 'delete'],
	ac: ['create', 'read', 'update', 'delete'],
	billing: ['read', 'manage'],
	todo: ['create', 'update', 'delete'],
	note: ['create', 'update', 'delete']
} as const;

type Statements = typeof STATEMENTS;

export type PermissionRequest = { [K in keyof Statements]?: Statements[K][number][] };

type Grants = { readonly [K in keyof Statements]: readonly Statements[K][number][] };

const ADMIN = { ...STATEMENTS, organization: ['update'] } as const satisfies Grants;

export const ROLE_GRANTS = {
	member: {
		organization: [],
		member: [],
		invitation: [],
		team: [],
		ac: ['read'],
		billing: ['read'],
		todo: ['create', 'update'],
		note: ['create', 'update']
	},
	admin: ADMIN,
	owner: { ...ADMIN, organization: ['update', 'delete'] }
} as const satisfies Record<string, Grants>;

type OrgRole = keyof typeof ROLE_GRANTS;

const isOrgRole = (role: string): role is OrgRole => Object.hasOwn(ROLE_GRANTS, role);

// Mirrors better-auth's `authorize`: every requested action granted, and at least one requested.
export function can(role: string, request: PermissionRequest): boolean {
	if (!isOrgRole(role)) return false;
	const grants: Grants = ROLE_GRANTS[role];
	const asked = Object.entries(request) as [keyof Statements, readonly string[]][];
	return (
		asked.length > 0 &&
		asked.every(
			([resource, actions]) =>
				actions.length > 0 &&
				actions.every((action) => (grants[resource] as readonly string[]).includes(action))
		)
	);
}

export interface Organization {
	id: string;
	name: string;
	slug: string;
}

export interface Member {
	id: string;
	organizationId: string;
	userId: string;
	role: string;
}

export interface UserOrganization {
	id: string;
	name: string;
	role: string;
}

export interface TeamMember {
	memberId: string;
	userId: string;
	role: string;
	name: string;
	email: string;
	image: string | null;
	joinedAt: Date;
}

export interface PendingInvitation {
	id: string;
	email: string;
	role: string;
	expiresAt: Date;
}

export interface Invitation {
	id: string;
	orgId: string;
	email: string;
	role: string;
	status: string;
	expiresAt: Date;
	orgName: string;
	inviterName: string;
}

export const isOpen = (invitation: Invitation, now: Date): boolean =>
	invitation.status === 'pending' && invitation.expiresAt.getTime() >= now.getTime();
