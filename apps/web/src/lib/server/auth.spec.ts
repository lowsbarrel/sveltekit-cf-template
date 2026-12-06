import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { member, organization, user } from './db/schema';
import { createAuth } from './adapters/auth';
import { authMethods } from './auth-methods';
import { buildPorts } from './ports';

const ORIGIN = 'http://localhost:8787';
const debugEnv = { ...env, EMAIL: undefined, EMAIL_DEBUG: 'true' };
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
