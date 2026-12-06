import type { Actor } from '@template/core/organizations/domain';
import {
	latestNotificationId,
	listNotifications,
	markRead,
	notificationsSince,
	notify,
	notifyOrg,
	unreadCount
} from '@template/core/notifications/service';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, ports, seedUsers } from '../../../tests/seed-users';
import { member, organization } from './db/schema';

const notifications = ports.notifications;
const orgId = 'org-n';
let alice: Actor;
let bob: Actor;
let outsider: Actor;

beforeEach(async () => {
	[alice, bob, outsider] = (await seedUsers([
		['Alice', 'alice@example.com'],
		['Bob', 'bob@example.com'],
		['Carol', 'carol@example.com']
	])) as [Actor, Actor, Actor];
	await db.insert(organization).values({ id: orgId, name: 'Acme', slug: 'acme' });
	await db.insert(member).values([
		{ id: crypto.randomUUID(), organizationId: orgId, userId: alice.id, role: 'owner' },
		{ id: crypto.randomUUID(), organizationId: orgId, userId: bob.id, role: 'member' }
	]);
});

describe('notify + inbox', () => {
	it('delivers a message and lists it for the recipient only', async () => {
		await notify(notifications, alice.id, {
			bodyKey: 'notif_note_created',
			params: { title: 'Hi' }
		});

		const forAlice = await listNotifications(notifications, alice);
		expect(forAlice).toHaveLength(1);
		expect(forAlice[0]?.bodyKey).toBe('notif_note_created');
		expect(JSON.parse(forAlice[0]?.params ?? '')).toEqual({ title: 'Hi' });

		expect(await listNotifications(notifications, bob)).toHaveLength(0);
		expect(await unreadCount(notifications, bob)).toBe(0);
	});

	it('keeps refresh rows out of the inbox but in the stream', async () => {
		await notify(notifications, alice.id, { kind: 'refresh', params: { invalidate: 'app:notes' } });
		expect(await listNotifications(notifications, alice)).toHaveLength(0);
		expect(await notificationsSince(notifications, alice, { sinceId: 0 })).toHaveLength(1);
	});
});

describe('notifyOrg fan-out', () => {
	it('reaches every member except the excluded actor', async () => {
		await notifyOrg(notifications, orgId, {
			bodyKey: 'notif_note_created',
			params: { title: 'x' },
			except: alice.id
		});
		expect(await listNotifications(notifications, alice)).toHaveLength(0);
		expect(await listNotifications(notifications, bob)).toHaveLength(1);
		expect(await listNotifications(notifications, outsider)).toHaveLength(0);
	});

	it('batches a fan-out larger than one insert', async () => {
		const bulkOrg = 'org-bulk';
		await db.insert(organization).values({ id: bulkOrg, name: 'Bulk', slug: 'bulk' });
		const recipients = await seedUsers(
			Array.from({ length: 1001 }, (_, i): [string, string] => ['M', `m${i}@example.com`])
		);
		await db.insert(member).values(
			recipients.map((u) => ({
				id: crypto.randomUUID(),
				organizationId: bulkOrg,
				userId: u.id,
				role: 'member'
			}))
		);

		const created = await notifyOrg(notifications, bulkOrg, {
			bodyKey: 'notif_note_created',
			params: {}
		});

		expect(created).toHaveLength(1001);
	});
});

describe('read state and cursor', () => {
	it('tracks unread, marks read, and scopes reads to the owner', async () => {
		const n = await notify(notifications, alice.id, {
			bodyKey: 'notif_note_created',
			params: {}
		});
		expect(await unreadCount(notifications, alice)).toBe(1);

		await expect(markRead(notifications, bob, { id: n.id })).rejects.toMatchObject({
			code: 'not_found'
		});
		expect(await unreadCount(notifications, alice)).toBe(1);

		await markRead(notifications, alice, { id: n.id });
		expect(await unreadCount(notifications, alice)).toBe(0);
	});

	it('marking all read clears only the caller’s unread', async () => {
		await notify(notifications, alice.id, { bodyKey: 'notif_note_created', params: {} });
		await notify(notifications, bob.id, { bodyKey: 'notif_note_created', params: {} });
		await markRead(notifications, alice, { all: true });
		expect(await unreadCount(notifications, alice)).toBe(0);
		expect(await unreadCount(notifications, bob)).toBe(1);
	});

	it('latestNotificationId advances with new rows', async () => {
		expect(await latestNotificationId(notifications, alice)).toBe(0);
		const n = await notify(notifications, alice.id, {
			bodyKey: 'notif_note_created',
			params: {}
		});
		expect(await latestNotificationId(notifications, alice)).toBe(n.id);
		expect(await notificationsSince(notifications, alice, { sinceId: n.id })).toHaveLength(0);
	});
});
