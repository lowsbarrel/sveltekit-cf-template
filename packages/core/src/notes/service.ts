import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import { notifyOrg } from '../notifications/service';
import type { Actor } from '../organizations/domain';
import { requireMember, requirePermission } from '../organizations/service';
import { organizationInput } from '../organizations/validation';
import type { Note } from './domain';
import type { NotePorts } from './ports';
import { createNoteInput, deleteNoteInput, updateNoteInput } from './validation';

export async function listNotes(ports: NotePorts, actor: Actor, input: unknown): Promise<Note[]> {
	const { organizationId } = parse(organizationInput, input);
	await requireMember(ports.organizations, actor, organizationId);
	return ports.notes.list(organizationId);
}

export async function createNote(ports: NotePorts, actor: Actor, input: unknown): Promise<Note> {
	const { organizationId, title, body } = parse(createNoteInput, input);
	await requirePermission(ports.organizations, actor, organizationId, { note: ['create'] });
	const created = await ports.notes.create(organizationId, actor.id, { title, body: body ?? '' });
	ports.defer(
		Promise.all([
			notifyOrg(ports.notifications, organizationId, {
				bodyKey: 'notif_note_created',
				params: { title: created.title },
				href: '/app/notes',
				except: actor.id
			}),
			notifyOrg(ports.notifications, organizationId, {
				kind: 'refresh',
				params: { invalidate: 'app:notes' },
				except: actor.id
			})
		])
	);
	return created;
}

export async function updateNote(ports: NotePorts, actor: Actor, input: unknown): Promise<Note> {
	const { organizationId, id, title, body } = parse(updateNoteInput, input);
	await requirePermission(ports.organizations, actor, organizationId, { note: ['update'] });
	if (title === undefined && body === undefined) throw new AppError('invalid', 'Nothing to update');
	const updated = await ports.notes.update(organizationId, id, { title, body });
	if (!updated) throw new AppError('not_found', 'Note not found');
	return updated;
}

export async function deleteNote(ports: NotePorts, actor: Actor, input: unknown): Promise<Note> {
	const { organizationId, id } = parse(deleteNoteInput, input);
	await requirePermission(ports.organizations, actor, organizationId, { note: ['delete'] });
	const deleted = await ports.notes.remove(organizationId, id);
	if (!deleted) throw new AppError('not_found', 'Note not found');
	return deleted;
}
