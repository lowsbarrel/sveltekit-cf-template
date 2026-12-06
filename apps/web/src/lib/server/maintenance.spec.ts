import { purgeExpired } from '@template/core/maintenance/service';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { notification, session, user, verification, webhookEvent } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);

const HOUR = 3_600_000;
const DAY = 86_400_000;

describe('purgeExpired', () => {
	it('deletes only expired sessions and verifications', async () => {
		const now = new Date();
		const past = new Date(now.getTime() - HOUR);
		const future = new Date(now.getTime() + HOUR);

		const userId = crypto.randomUUID();
		await db.insert(user).values({ id: userId, name: 'Ada', email: 'ada@example.com' });
		await db.insert(session).values([
			{ id: crypto.randomUUID(), token: 'expired', userId, expiresAt: past },
			{ id: crypto.randomUUID(), token: 'valid', userId, expiresAt: future }
		]);
		await db.insert(verification).values([
			{ id: crypto.randomUUID(), identifier: 'a', value: 'v', expiresAt: past },
			{ id: crypto.randomUUID(), identifier: 'b', value: 'v', expiresAt: future }
		]);

		expect(await purgeExpired(ports.maintenance, now)).toEqual({
			sessions: 1,
			verifications: 1,
			notifications: 0,
			webhookEvents: 0
		});
		expect(await db.select().from(session)).toHaveLength(1);
		expect(await db.select().from(verification)).toHaveLength(1);
	});

	it('is a no-op when nothing is expired', async () => {
		expect(await purgeExpired(ports.maintenance)).toEqual({
			sessions: 0,
			verifications: 0,
			notifications: 0,
			webhookEvents: 0
		});
	});

	it('prunes notifications past 90 days and webhook events past 30 days', async () => {
		const now = new Date();
		const userId = crypto.randomUUID();
		await db.insert(user).values({ id: userId, name: 'Ada', email: 'ada@example.com' });
		await db.insert(notification).values([
			{ userId, createdAt: new Date(now.getTime() - 91 * DAY) },
			{ userId, createdAt: new Date(now.getTime() - 89 * DAY) }
		]);
		await db.insert(webhookEvent).values([
			{
				id: crypto.randomUUID(),
				provider: 'creem',
				eventType: 'subscription.paid',
				receivedAt: new Date(now.getTime() - 31 * DAY)
			},
			{
				id: crypto.randomUUID(),
				provider: 'creem',
				eventType: 'subscription.paid',
				receivedAt: new Date(now.getTime() - 29 * DAY)
			}
		]);

		expect(await purgeExpired(ports.maintenance, now)).toMatchObject({
			notifications: 1,
			webhookEvents: 1
		});
		expect(await db.select().from(notification)).toHaveLength(1);
		expect(await db.select().from(webhookEvent)).toHaveLength(1);
	});
});
