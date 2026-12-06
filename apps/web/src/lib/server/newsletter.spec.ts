import { env } from 'cloudflare:workers';
import { sha256Hex } from '@template/core/newsletter/domain';
import type { NewsletterPorts } from '@template/core/newsletter/ports';
import { confirm, subscribe } from '@template/core/newsletter/service';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { turnstile } from './adapters/turnstile';
import { newsletterSubscriber } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);

let sent: { to: string; url: string }[] = [];
const newsletter: NewsletterPorts = {
	...ports.newsletter,
	captcha: turnstile({}),
	rateLimit: () => Promise.resolve(true),
	mailer: {
		...ports.mailer,
		sendNewsletterConfirm: (mail) => {
			sent.push(mail);
			return Promise.resolve();
		}
	},
	defer: (task) => {
		void task;
	}
};
const blocked: NewsletterPorts = { ...newsletter, rateLimit: () => Promise.resolve(false) };

const request = { origin: 'https://example.com', ip: '203.0.113.1' };

beforeEach(() => {
	sent = [];
});

function rows() {
	return db.select().from(newsletterSubscriber);
}

async function byEmail(email: string) {
	const [row] = await db
		.select()
		.from(newsletterSubscriber)
		.where(eq(newsletterSubscriber.email, email))
		.limit(1);
	return row;
}

async function seed(email: string, token: string, opts: { expiresInMs: number }) {
	await db.insert(newsletterSubscriber).values({
		email,
		status: 'pending',
		confirmTokenHash: await sha256Hex(token),
		confirmTokenExpiresAt: new Date(Date.now() + opts.expiresInMs)
	});
}

describe('newsletter subscribe', () => {
	it('creates a pending subscriber and mails a link carrying the confirm token', async () => {
		await subscribe(newsletter, request, { email: 'reader@example.com' });

		const row = await byEmail('reader@example.com');
		expect(row?.status).toBe('pending');
		expect(row?.confirmTokenExpiresAt?.getTime()).toBeGreaterThan(Date.now());
		expect(row?.confirmedAt).toBeNull();

		expect(sent).toHaveLength(1);
		const link = new URL(sent[0]?.url ?? '');
		expect(link.origin + link.pathname).toBe('https://example.com/newsletter/confirm');
		expect(await sha256Hex(link.searchParams.get('token') ?? '')).toBe(row?.confirmTokenHash);
	});

	it('normalizes casing so variants collapse to one row', async () => {
		await subscribe(newsletter, request, { email: 'Reader@Example.com' });
		await subscribe(newsletter, request, { email: 'reader@example.com' });

		const all = await rows();
		expect(all).toHaveLength(1);
		expect(all[0]?.email).toBe('reader@example.com');
	});

	it('resolves identically for a new and an already-pending address, rotating the token', async () => {
		await expect(
			subscribe(newsletter, request, { email: 'a@example.com' })
		).resolves.toBeUndefined();
		const first = await byEmail('a@example.com');

		await expect(
			subscribe(newsletter, request, { email: 'a@example.com' })
		).resolves.toBeUndefined();
		const second = await byEmail('a@example.com');

		expect(second?.status).toBe('pending');
		expect(second?.confirmTokenHash).not.toBe(first?.confirmTokenHash);
		expect(await rows()).toHaveLength(1);
	});

	it('does not re-issue a token or resolve differently for a confirmed address', async () => {
		await db.insert(newsletterSubscriber).values({
			email: 'done@example.com',
			status: 'confirmed',
			confirmTokenHash: null,
			confirmedAt: new Date()
		});

		await expect(
			subscribe(newsletter, request, { email: 'done@example.com' })
		).resolves.toBeUndefined();

		const row = await byEmail('done@example.com');
		expect(row?.status).toBe('confirmed');
		expect(row?.confirmTokenHash).toBeNull();
		expect(sent).toHaveLength(0);
	});

	it('rejects a malformed email without creating a row', async () => {
		await expect(subscribe(newsletter, request, { email: 'nope' })).rejects.toMatchObject({
			code: 'invalid'
		});
		expect(await rows()).toHaveLength(0);
	});

	it('throws rate_limited and writes nothing when the limiter rejects', async () => {
		await expect(
			subscribe(blocked, request, { email: 'blocked@example.com' })
		).rejects.toMatchObject({ code: 'rate_limited' });
		expect(await rows()).toHaveLength(0);
	});

	it('requires a captcha token once a Turnstile secret is set', async () => {
		await expect(
			subscribe(
				{ ...newsletter, captcha: turnstile({ TURNSTILE_SECRET_KEY: 'secret' }) },
				request,
				{
					email: 'bot@example.com'
				}
			)
		).rejects.toMatchObject({ code: 'invalid' });
		expect(await rows()).toHaveLength(0);
	});
});

describe('newsletter confirm', () => {
	it('marks a pending subscriber confirmed for a valid token', async () => {
		await seed('c@example.com', 'valid-token', { expiresInMs: 60_000 });

		await confirm(newsletter, { token: 'valid-token' });

		const row = await byEmail('c@example.com');
		expect(row?.status).toBe('confirmed');
		expect(row?.confirmedAt).not.toBeNull();
	});

	it('is idempotent when the same link is followed twice', async () => {
		await seed('c@example.com', 'valid-token', { expiresInMs: 60_000 });

		await confirm(newsletter, { token: 'valid-token' });
		await expect(confirm(newsletter, { token: 'valid-token' })).resolves.toBeUndefined();

		expect((await byEmail('c@example.com'))?.status).toBe('confirmed');
	});

	it('rejects an expired token', async () => {
		await seed('exp@example.com', 'stale-token', { expiresInMs: -1000 });

		await expect(confirm(newsletter, { token: 'stale-token' })).rejects.toMatchObject({
			code: 'invalid'
		});
		expect((await byEmail('exp@example.com'))?.status).toBe('pending');
	});

	it('rejects an unknown or empty token', async () => {
		for (const token of ['never-issued', '', null]) {
			await expect(confirm(newsletter, { token })).rejects.toMatchObject({ code: 'invalid' });
		}
	});
});
