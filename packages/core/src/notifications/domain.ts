export const INBOX_LIMIT = 30;

type NotifKind = 'message' | 'refresh';

export type NotifBodyKey = 'notif_note_created';

export interface Notification {
	id: number;
	userId: string;
	kind: string;
	bodyKey: string | null;
	params: string | null;
	href: string | null;
	readAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface Notif {
	id: number;
	kind: NotifKind;
	bodyKey: NotifBodyKey | null;
	params: string | null;
	href: string | null;
	readAt: string | null;
	createdAt: string;
}

export interface NotifyInput {
	kind?: NotifKind;
	bodyKey?: NotifBodyKey;
	params?: Record<string, unknown>;
	href?: string;
}

export interface NewNotification {
	userId: string;
	kind: NotifKind;
	bodyKey: NotifBodyKey | null;
	params: string | null;
	href: string | null;
}

export function newNotification(userId: string, input: NotifyInput): NewNotification {
	return {
		userId,
		kind: input.kind ?? 'message',
		bodyKey: input.bodyKey ?? null,
		params: input.params ? JSON.stringify(input.params) : null,
		href: input.href ?? null
	};
}
