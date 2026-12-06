import type { NoteRepository } from '@template/core/notes/ports';
import { AppError } from '@template/errors/app-error';
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../client';
import { note } from '../schema';
import { withTenant } from '../tenant';

const NOTE = {
	id: note.id,
	organizationId: note.organizationId,
	title: note.title,
	body: note.body,
	createdBy: note.createdBy,
	createdAt: note.createdAt,
	updatedAt: note.updatedAt
};

export function noteRepository(db: Db): NoteRepository {
	const owned = (organizationId: string, id: number) =>
		and(eq(note.id, id), eq(note.organizationId, organizationId));
	return {
		list(organizationId) {
			return withTenant(db, organizationId, (tx) =>
				tx
					.select(NOTE)
					.from(note)
					.where(eq(note.organizationId, organizationId))
					.orderBy(desc(note.id))
			);
		},
		create(organizationId, createdBy, fields) {
			return withTenant(db, organizationId, async (tx) => {
				const [row] = await tx
					.insert(note)
					.values({ ...fields, organizationId, createdBy })
					.returning(NOTE);
				if (!row) throw new AppError('internal', 'insert returned no row');
				return row;
			});
		},
		update(organizationId, id, fields) {
			return withTenant(db, organizationId, async (tx) => {
				const [updated] = await tx
					.update(note)
					.set(fields)
					.where(owned(organizationId, id))
					.returning(NOTE);
				return updated ?? null;
			});
		},
		remove(organizationId, id) {
			return withTenant(db, organizationId, async (tx) => {
				const [deleted] = await tx.delete(note).where(owned(organizationId, id)).returning(NOTE);
				return deleted ?? null;
			});
		}
	};
}
