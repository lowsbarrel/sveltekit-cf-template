import type { Actor } from '@template/core/organizations/domain';
import { mintRealtimeToken } from '@template/core/realtime/service';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { realtimeTokens } from './adapters/realtime-token';
import { member, organization, user } from './db/schema';
import { buildPorts } from './ports';

const SECRET = 'test-realtime-secret';
const { db, ports } = buildPorts({
	...env,
	REALTIME_SECRET: SECRET,
	PUBLIC_REALTIME_URL: 'wss://rt.example.dev'
});
const realtime = ports.realtime;
const input = { organizationId: 'rt-org-a', room: 'notes' };

let insider: Actor;
let outsider: Actor;

beforeEach(async () => {
	const rows = await db
		.insert(user)
		.values([
			{ id: crypto.randomUUID(), name: 'Insider', email: 'rt-insider@example.com' },
			{ id: crypto.randomUUID(), name: 'Outsider', email: 'rt-outsider@example.com' }
		])
		.returning();
	[insider, outsider] = rows.map((r) => ({ id: r.id })) as [Actor, Actor];

	await db.insert(organization).values({ id: input.organizationId, name: 'RT', slug: 'rt' });
	await db.insert(member).values({
		id: crypto.randomUUID(),
		organizationId: input.organizationId,
		userId: insider.id,
		role: 'member'
	});
});

describe('realtime capability token', () => {
	it('mints for a member and round-trips through verify, org-prefixing the room', async () => {
		const { token, url, room } = await mintRealtimeToken(realtime, insider, input);
		expect(url).toBe('wss://rt.example.dev');
		expect(room).toBe('rt-org-a:notes');

		const claims = await realtimeTokens(SECRET).verify(token);
		expect(claims).toMatchObject({ sub: insider.id, room: 'rt-org-a:notes' });
	});

	it('refuses to mint for a non-member', async () => {
		await expect(mintRealtimeToken(realtime, outsider, input)).rejects.toMatchObject({
			code: 'forbidden'
		});
	});

	it('refuses to mint without a secret', async () => {
		await expect(
			mintRealtimeToken({ ...realtime, tokens: null }, insider, input)
		).rejects.toMatchObject({ code: 'internal' });
	});

	it('rejects a tampered token', async () => {
		const { token } = await mintRealtimeToken(realtime, insider, input);
		const tampered = token.slice(0, -2) + (token.endsWith('A') ? 'B' : 'A');
		expect(await realtimeTokens(SECRET).verify(tampered)).toBeNull();
	});

	it('rejects a token signed with a different secret', async () => {
		const { token } = await mintRealtimeToken(realtime, insider, input);
		expect(await realtimeTokens('a-different-secret').verify(token)).toBeNull();
	});
});
