import { env } from 'cloudflare:workers';
import { AVATAR_MAX_BYTES } from '@template/core/accounts/domain';
import {
	avatarUploadTarget,
	completeOnboarding,
	confirmAvatarUpload,
	eraseUserData,
	ownsEntitledOrg,
	replayErasures,
	revokeSession,
	uploadEnabled
} from '@template/core/accounts/service';
import type { Actor } from '@template/core/organizations/domain';
import type { FileStore } from '@template/core/storage/ports';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { r2Storage } from './adapters/r2-storage';
import { member, organization, purchase, session, user } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);
const unconfigured = { ...ports.accounts, files: null };
const configured = {
	...ports.accounts,
	files: r2Storage({
		R2_ACCESS_KEY_ID: 'akia-test',
		R2_SECRET_ACCESS_KEY: 'secret-test',
		R2_ACCOUNT_ID: 'acct123',
		R2_BUCKET: 'bucket',
		R2_PUBLIC_URL: 'https://cdn.example.com/'
	})
};

function memoryStore(objects: Map<string, string>): FileStore {
	return {
		publicUrl: 'https://cdn.example.com',
		presignUpload: (key) => Promise.resolve(`https://upload.test/${key}`),
		head: (key) => {
			const body = objects.get(key);
			return Promise.resolve(
				body == null ? null : { size: body.length, contentType: 'image/png', etag: 'e1' }
			);
		},
		put: (key, body) => {
			objects.set(key, body);
			return Promise.resolve();
		},
		delete: (key) => {
			objects.delete(key);
			return Promise.resolve();
		},
		list: (prefix) => Promise.resolve([...objects.keys()].filter((key) => key.startsWith(prefix)))
	};
}

const png = { contentType: 'image/png', size: 1024 };

let alice: Actor;
let bob: Actor;

beforeEach(async () => {
	alice = { id: crypto.randomUUID() };
	bob = { id: crypto.randomUUID() };
	await db.insert(user).values([
		{ id: alice.id, name: 'Alice', email: 'alice@example.com' },
		{ id: bob.id, name: 'Bob', email: 'bob@example.com' }
	]);
});

async function load(id: string) {
	const [row] = await db.select().from(user).where(eq(user.id, id));
	return row;
}

describe('completeOnboarding', () => {
	it('stamps onboardedAt for the acting user only', async () => {
		expect((await load(alice.id))?.onboardedAt).toBeNull();

		const updated = await completeOnboarding(ports.accounts, alice);
		expect(updated.onboardedAt).toBeInstanceOf(Date);

		expect((await load(alice.id))?.onboardedAt).toBeInstanceOf(Date);
		expect((await load(bob.id))?.onboardedAt).toBeNull();
	});
});

describe('avatar upload', () => {
	it('reports storage unconfigured and refuses to presign', async () => {
		expect(uploadEnabled(unconfigured)).toBe(false);
		await expect(avatarUploadTarget(unconfigured, alice, png)).rejects.toMatchObject({
			code: 'invalid'
		});
	});

	it('presigns an actor-scoped key with the content type and length bound when configured', async () => {
		expect(uploadEnabled(configured)).toBe(true);
		const { uploadUrl } = await avatarUploadTarget(configured, alice, png);

		expect(uploadUrl).toContain(`acct123.r2.cloudflarestorage.com/bucket/avatars/${alice.id}`);
		expect(uploadUrl).toContain('X-Amz-Signature=');
		const signed = new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders');
		expect(signed).toContain('content-type');
		expect(signed).toContain('content-length');
	});

	it('refuses a malformed request, a disallowed type or an oversized file before signing', async () => {
		for (const body of [
			{},
			{ contentType: 'application/pdf', size: 1024 },
			{ contentType: 'image/png', size: AVATAR_MAX_BYTES + 1 }
		]) {
			await expect(avatarUploadTarget(configured, alice, body)).rejects.toMatchObject({
				code: 'invalid'
			});
		}
	});

	it('confirm refuses when storage is unconfigured', async () => {
		await expect(confirmAvatarUpload(unconfigured, alice)).rejects.toMatchObject({
			code: 'invalid'
		});
	});

	it('confirm stores a cache-busted public URL for the uploaded object', async () => {
		const files = memoryStore(new Map([[`avatars/${alice.id}`, 'png-bytes']]));
		const { image } = await confirmAvatarUpload({ ...ports.accounts, files }, alice);
		expect(image).toBe(`https://cdn.example.com/avatars/${alice.id}?v=e1`);
		expect((await load(alice.id))?.image).toBe(image);
	});
});

describe('erasure', () => {
	it('is a no-op (never throws) when storage is unconfigured', async () => {
		await expect(eraseUserData(unconfigured, alice.id)).resolves.toBeUndefined();
	});

	it('deletes the avatar and leaves a tombstone that replay re-applies', async () => {
		const objects = new Map([
			[`avatars/${alice.id}`, 'a'],
			[`avatars/${bob.id}`, 'b']
		]);
		const accounts = { ...ports.accounts, files: memoryStore(objects) };

		await eraseUserData(accounts, alice.id);
		expect(objects.has(`avatars/${alice.id}`)).toBe(false);
		expect(JSON.parse(objects.get(`erasures/${alice.id}.json`) ?? '{}')).toMatchObject({
			userId: alice.id
		});

		objects.set(`avatars/${alice.id}`, 'restored');
		expect(await replayErasures(accounts)).toEqual({ tombstones: 1, deleted: 1 });
		expect(await load(alice.id)).toBeUndefined();
		expect(objects.has(`avatars/${alice.id}`)).toBe(false);
		expect(await load(bob.id)).toBeDefined();
		expect(objects.has(`avatars/${bob.id}`)).toBe(true);
	});

	it('writes the tombstone even when the avatar delete fails', async () => {
		const objects = new Map([[`avatars/${alice.id}`, 'a']]);
		const files = { ...memoryStore(objects), delete: () => Promise.reject(new Error('r2 down')) };

		await eraseUserData({ ...ports.accounts, files }, alice.id);
		expect(objects.has(`erasures/${alice.id}.json`)).toBe(true);
	});
});

describe('sessions', () => {
	it('refuses to revoke the current session and scopes revocation to the actor', async () => {
		const expiresAt = new Date(Date.now() + 60_000);
		await db.insert(session).values([
			{ id: 's-alice', token: 't-alice', userId: alice.id, expiresAt },
			{ id: 's-bob', token: 't-bob', userId: bob.id, expiresAt }
		]);
		await expect(
			revokeSession(ports.accounts, alice, { id: 's-alice', currentSessionId: 's-alice' })
		).rejects.toMatchObject({ code: 'invalid' });
		await expect(
			revokeSession(ports.accounts, alice, { id: 's-bob', currentSessionId: 's-alice' })
		).rejects.toMatchObject({ code: 'not_found' });
		await expect(
			revokeSession(ports.accounts, bob, { id: 's-bob', currentSessionId: null })
		).resolves.toBeUndefined();
	});
});

describe('ownsEntitledOrg', () => {
	it('counts a one-time (lifetime) purchase as entitled and ignores free owners', async () => {
		const lifetime = {
			...ports.accounts,
			billing: { ...ports.accounts.billing, products: { lifetime: 'prod_life' } }
		};
		const organizationId = 'org-life';
		await db
			.insert(organization)
			.values({ id: organizationId, name: 'Lifetime', slug: 'lifetime' });
		await db
			.insert(member)
			.values({ id: crypto.randomUUID(), organizationId, userId: alice.id, role: 'owner' });
		await db.insert(purchase).values({
			id: crypto.randomUUID(),
			organizationId,
			creemOrderId: 'order_life',
			creemCustomerId: 'cust_life',
			creemProductId: 'prod_life',
			status: 'paid',
			purchasedAt: new Date()
		});

		expect(await ownsEntitledOrg(lifetime, alice)).toBe(true);
		expect(await ownsEntitledOrg(lifetime, bob)).toBe(false);
	});
});
