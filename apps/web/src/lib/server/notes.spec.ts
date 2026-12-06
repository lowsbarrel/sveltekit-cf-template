import type { Actor } from '@template/core/organizations/domain';
import { createNote, deleteNote, listNotes, updateNote } from '@template/core/notes/service';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, ports, seedUsers } from '../../../tests/seed-users';
import { member, organization } from './db/schema';

const notes = ports.notes;

const orgA = 'org-a';
const orgB = 'org-b';
let ownerA: Actor;
let memberA: Actor;
let memberB: Actor;

beforeEach(async () => {
	[ownerA, memberA, memberB] = (await seedUsers([
		['Owner A', 'owner-a@example.com'],
		['Member A', 'member-a@example.com'],
		['Member B', 'member-b@example.com']
	])) as [Actor, Actor, Actor];

	await db.insert(organization).values([
		{ id: orgA, name: 'Acme', slug: 'acme' },
		{ id: orgB, name: 'Globex', slug: 'globex' }
	]);
	await db.insert(member).values([
		{ id: crypto.randomUUID(), organizationId: orgA, userId: ownerA.id, role: 'owner' },
		{ id: crypto.randomUUID(), organizationId: orgA, userId: memberA.id, role: 'member' },
		{ id: crypto.randomUUID(), organizationId: orgB, userId: memberB.id, role: 'member' }
	]);
});

describe('notes service', () => {
	it('creates and lists notes for a member of the org', async () => {
		const created = await createNote(notes, memberA, {
			organizationId: orgA,
			title: 'Team note',
			body: 'Hello'
		});
		expect(created.organizationId).toBe(orgA);
		expect(created.createdBy).toBe(memberA.id);

		const listed = await listNotes(notes, ownerA, { organizationId: orgA });
		expect(listed).toHaveLength(1);
		expect(listed[0]?.title).toBe('Team note');
	});

	it('fans the new note out to the other members through the deferred port', async () => {
		const deferred: Promise<unknown>[] = [];
		await createNote({ ...notes, defer: (task) => deferred.push(task) }, memberA, {
			organizationId: orgA,
			title: 'Ping'
		});
		await Promise.all(deferred);
		const unread = await ports.notifications.notifications.unreadCount(ownerA.id);
		expect(unread).toBe(1);
		expect(await ports.notifications.notifications.unreadCount(memberA.id)).toBe(0);
	});
});

describe('cross-tenant isolation', () => {
	it('refuses to list another org’s notes for a non-member', async () => {
		await createNote(notes, ownerA, { organizationId: orgA, title: 'Secret' });

		await expect(listNotes(notes, memberB, { organizationId: orgA })).rejects.toMatchObject({
			code: 'forbidden'
		});
		expect(await listNotes(notes, memberB, { organizationId: orgB })).toHaveLength(0);
	});

	it('cannot update or delete across the tenant boundary', async () => {
		const target = await createNote(notes, ownerA, { organizationId: orgA, title: 'Original' });

		await expect(
			updateNote(notes, memberB, { organizationId: orgB, id: target.id, title: 'Hacked' })
		).rejects.toMatchObject({ code: 'not_found' });

		await expect(
			updateNote(notes, memberB, { organizationId: orgA, id: target.id, title: 'Hacked' })
		).rejects.toMatchObject({ code: 'forbidden' });
		await expect(
			deleteNote(notes, memberB, { organizationId: orgA, id: target.id })
		).rejects.toMatchObject({ code: 'forbidden' });

		const listed = await listNotes(notes, ownerA, { organizationId: orgA });
		expect(listed).toHaveLength(1);
		expect(listed[0]?.title).toBe('Original');
	});
});

describe('role checks within an org', () => {
	it('lets a plain member create and update but not delete', async () => {
		const created = await createNote(notes, memberA, { organizationId: orgA, title: 'Draft' });

		const updated = await updateNote(notes, memberA, {
			organizationId: orgA,
			id: created.id,
			title: 'Revised'
		});
		expect(updated.title).toBe('Revised');

		await expect(
			deleteNote(notes, memberA, { organizationId: orgA, id: created.id })
		).rejects.toMatchObject({ code: 'forbidden' });

		const deleted = await deleteNote(notes, ownerA, { organizationId: orgA, id: created.id });
		expect(deleted.id).toBe(created.id);
		expect(await listNotes(notes, ownerA, { organizationId: orgA })).toHaveLength(0);
	});
});
