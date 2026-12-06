import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { invitation, member, organization, purchase, user } from './db/schema';
import { createAuth } from './adapters/auth';
import { authMethods } from './auth-methods';
import { buildPorts } from './ports';

const ORIGIN = 'http://localhost:8787';
const debugEnv = {
	...env,
	EMAIL: undefined,
	EMAIL_DEBUG: 'true',
	CREEM_PRODUCT_PRO: 'prod_pro',
	CREEM_PRODUCT_LIFETIME: 'prod_life',
	R2_PUBLIC_URL: 'https://cdn.example.com'
};
const { db, ports } = buildPorts(debugEnv);
const auth = createAuth(debugEnv, db, ports, { baseURL: ORIGIN });
const credentials = { email: 'verify@example.com', password: 'a-good-password', name: 'Verify' };

let emails: { to: string; subject: string; body?: string }[] = [];

beforeEach(() => {
	emails = [];
	vi.spyOn(console, 'info').mockImplementation((entry: unknown) => {
		const line = entry as { event?: string; to: string; subject: string; body?: string };
		if (line.event === 'email_skipped') emails.push(line);
	});
});

afterEach(() => vi.restoreAllMocks());

function linkFrom(body: string | undefined) {
	const match = body?.match(/https?:\/\/\S+/);
	if (!match) throw new Error('no link in email body - is EMAIL_DEBUG set in .dev.vars?');
	return new URL(match[0]);
}

function present<T>(row: T | undefined): T {
	if (row === undefined) throw new Error('expected a row');
	return row;
}

async function signedUpUser() {
	const [row] = await db.select().from(user).where(eq(user.email, credentials.email));
	return present(row);
}

async function signInWithOrg(email: string) {
	const body = { email, password: 'a-good-password', name: 'Inviter' };
	await auth.api.signUpEmail({ body });
	const confirmation = emails.find((e) => e.subject === 'Confirm your email');
	const token = linkFrom(confirmation?.body).searchParams.get('token') ?? '';
	await auth.api.verifyEmail({ query: { token } });
	const signed = await auth.api.signInEmail({ body, returnHeaders: true });
	const headers = new Headers({
		cookie: (signed.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
	});
	const [created] = await db.select().from(user).where(eq(user.email, email));
	const userId = present(created).id;
	const [membership] = await db.select().from(member).where(eq(member.userId, userId));
	return { headers, userId, orgId: present(membership).organizationId };
}

describe('authMethods', () => {
	it('reports email as usable only when mail can actually leave', () => {
		expect(authMethods({ ...env, EMAIL: undefined, EMAIL_DEBUG: '' }).email).toBe(false);
		expect(authMethods({ ...env, EMAIL: undefined, EMAIL_DEBUG: 'true' }).email).toBe(true);
	});

	it('reports google as unusable unless BOTH halves of the credential are set', () => {
		const half = { ...env, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: '' };
		expect(authMethods(half).google).toBe(false);
		expect(authMethods({ ...half, GOOGLE_CLIENT_SECRET: 'secret' }).google).toBe(true);
	});
});

describe('email verification', () => {
	it('refuses to sign in a password user until the address is proven', async () => {
		await auth.api.signUpEmail({ body: credentials });

		expect((await signedUpUser()).emailVerified).toBe(false);

		await expect(
			auth.api.signInEmail({
				body: { email: credentials.email, password: credentials.password }
			})
		).rejects.toThrow();
	});

	it('sends a confirmation link on sign-up, and honouring it unlocks sign-in', async () => {
		await auth.api.signUpEmail({ body: credentials });

		const confirmation = emails.find((e) => e.subject === 'Confirm your email');
		expect(confirmation?.to).toBe('v***@example.com');

		const token = linkFrom(confirmation?.body).searchParams.get('token');
		expect(token).toBeTruthy();

		await auth.api.verifyEmail({ query: { token: token ?? '' } });

		expect((await signedUpUser()).emailVerified).toBe(true);

		const session = await auth.api.signInEmail({
			body: { email: credentials.email, password: credentials.password }
		});
		expect(session.user.email).toBe(credentials.email);
	});
});

describe('signup side effects', () => {
	it('gives every new user an organization they own, so they can be billed', async () => {
		await auth.api.signUpEmail({ body: credentials });

		const created = await signedUpUser();
		const [membership] = await db.select().from(member).where(eq(member.userId, created.id));

		expect(present(membership).role).toBe('owner');

		const [org] = await db
			.select()
			.from(organization)
			.where(eq(organization.id, present(membership).organizationId));
		expect(present(org).name).toBe("Verify's workspace");
	});
});

describe('invite member limits', () => {
	function buy(orgId: string, productId: string, orderId: string) {
		return db.insert(purchase).values({
			id: crypto.randomUUID(),
			organizationId: orgId,
			creemOrderId: orderId,
			creemCustomerId: `cust_${orderId}`,
			creemProductId: productId,
			status: 'paid',
			purchasedAt: new Date()
		});
	}

	it('lets an org on a one-time (lifetime) purchase invite past the free member cap', async () => {
		const { headers, orgId } = await signInWithOrg('lifetime@example.com');
		await buy(orgId, 'prod_life', 'order_life');

		await auth.api.createInvitation({
			body: { email: 'second@example.com', role: 'member', organizationId: orgId },
			headers
		});

		const invites = await db.select().from(invitation).where(eq(invitation.organizationId, orgId));
		expect(invites).toHaveLength(1);
	});

	it('does not count expired pending invitations against the member cap', async () => {
		const { headers, orgId, userId } = await signInWithOrg('expiry@example.com');
		await buy(orgId, 'prod_pro', 'order_pro');
		await db.insert(invitation).values([
			...Array.from({ length: 8 }, (_, i) => ({
				id: `live-${i}`,
				organizationId: orgId,
				email: `live${i}@example.com`,
				role: 'member',
				status: 'pending',
				expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
				inviterId: userId
			})),
			{
				id: 'dead-0',
				organizationId: orgId,
				email: 'dead@example.com',
				role: 'member',
				status: 'pending',
				expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
				inviterId: userId
			}
		]);

		await auth.api.createInvitation({
			body: { email: 'ninth@example.com', role: 'member', organizationId: orgId },
			headers
		});

		expect(
			await db.select().from(invitation).where(eq(invitation.organizationId, orgId))
		).toHaveLength(10);
	});
});

describe('change email', () => {
	it('asks the current address to confirm, never mailing the new one', async () => {
		const { headers } = await signInWithOrg('current@example.com');
		emails = [];

		await auth.api.changeEmail({ body: { newEmail: 'next@elsewhere.com' }, headers });

		expect(emails).toEqual([
			expect.objectContaining({ to: 'c***@example.com', subject: 'Confirm your new email' })
		]);
	});
});

describe('profile image guard', () => {
	it('only stores an avatar URL from the configured R2 origin', async () => {
		const { headers, userId } = await signInWithOrg('image@example.com');
		const load = async () => present((await db.select().from(user).where(eq(user.id, userId)))[0]);

		await auth.api.updateUser({
			body: { image: 'https://cdn.example.com/avatars/me?v=2' },
			headers
		});
		expect((await load()).image).toBe('https://cdn.example.com/avatars/me?v=2');

		await auth.api.updateUser({
			body: { name: 'Renamed', image: 'https://evil.example.com/track.png' },
			headers
		});
		expect((await load()).name).toBe('Renamed');
		expect((await load()).image).toBe('https://cdn.example.com/avatars/me?v=2');

		await expect(
			auth.api.updateUser({ body: { image: 'https://evil.example.com/track.png' }, headers })
		).rejects.toThrow();
		expect((await load()).image).toBe('https://cdn.example.com/avatars/me?v=2');

		await auth.api.updateUser({ body: { image: '' }, headers });
		expect((await load()).image).toBe('');
	});
});
