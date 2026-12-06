import type { OrganizationPorts } from '../organizations/ports';
import type { NewNotification, Notification } from './domain';

export interface NotificationRepository {
	insert(rows: NewNotification[]): Promise<Notification[]>;
	listInbox(userId: string, limit: number): Promise<Notification[]>;
	latestId(userId: string): Promise<number>;
	listSince(userId: string, sinceId: number, limit: number): Promise<Notification[]>;
	unreadCount(userId: string): Promise<number>;
	markRead(userId: string, id: number): Promise<Notification | null>;
	markAllRead(userId: string): Promise<void>;
}

export interface NotificationPorts {
	notifications: NotificationRepository;
	organizations: OrganizationPorts;
}
