export interface Note {
	id: number;
	organizationId: string;
	title: string;
	body: string;
	createdBy: string | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface NoteFields {
	title: string;
	body: string;
}
