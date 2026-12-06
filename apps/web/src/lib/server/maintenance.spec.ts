import { purgeExpired } from '@template/core/maintenance/service';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { session, user, verification } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);

const HOUR = 3_600_000;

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

		expect(await purgeExpired(ports.maintenance, now)).toEqual({ sessions: 1, verifications: 1 });
		expect(await db.select().from(session)).toHaveLength(1);
		expect(await db.select().from(verification)).toHaveLength(1);
	});

	it('is a no-op when nothing is expired', async () => {
		expect(await purgeExpired(ports.maintenance)).toEqual({ sessions: 0, verifications: 0 });
	});
});
