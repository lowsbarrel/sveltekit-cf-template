import type { NotificationPorts } from '../notifications/ports';
import type { OrganizationPorts } from '../organizations/ports';
import type { Note, NoteFields } from './domain';

export interface NoteRepository {
	list(organizationId: string): Promise<Note[]>;
	create(organizationId: string, createdBy: string, fields: NoteFields): Promise<Note>;
	update(
		organizationId: string,
		id: number,
		fields: { [K in keyof NoteFields]?: NoteFields[K] | undefined }
	): Promise<Note | null>;
	remove(organizationId: string, id: number): Promise<Note | null>;
}

export interface NotePorts {
	notes: NoteRepository;
	organizations: OrganizationPorts;
	notifications: NotificationPorts;
	defer(task: Promise<unknown>): void;
}
