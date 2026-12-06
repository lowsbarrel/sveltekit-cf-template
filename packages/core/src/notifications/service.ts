import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import type { Actor } from '../organizations/domain';
import { INBOX_LIMIT, newNotification, type Notification, type NotifyInput } from './domain';
import type { NotificationPorts } from './ports';
import { markReadInput, sinceInput } from './validation';

export async function notify(
	ports: NotificationPorts,
	userId: string,
	input: NotifyInput
): Promise<Notification> {
	const [created] = await ports.notifications.insert([newNotification(userId, input)]);
	if (!created) throw new AppError('internal', 'insert returned no row');
	return created;
}

export async function notifyOrg(
	ports: NotificationPorts,
	organizationId: string,
	input: NotifyInput & { except?: string }
): Promise<Notification[]> {
	const members = await ports.organizations.organizations.listMembers(organizationId);
	const targets = members.map((m) => m.userId).filter((id) => id !== input.except);
	if (!targets.length) return [];
	return ports.notifications.insert(targets.map((userId) => newNotification(userId, input)));
}

export function listNotifications(
	ports: NotificationPorts,
	actor: Actor,
	limit = INBOX_LIMIT
): Promise<Notification[]> {
	return ports.notifications.listInbox(actor.id, limit);
}

export function latestNotificationId(ports: NotificationPorts, actor: Actor): Promise<number> {
	return ports.notifications.latestId(actor.id);
}

export async function inbox(
	ports: NotificationPorts,
	actor: Actor
): Promise<{ notifications: Notification[]; latestId: number }> {
	const latestId = await ports.notifications.latestId(actor.id);
	const notifications = await ports.notifications.listInbox(actor.id, INBOX_LIMIT);
	return { notifications, latestId: notifications[0]?.id ?? latestId };
}

export function notificationsSince(
	ports: NotificationPorts,
	actor: Actor,
	input: unknown
): Promise<Notification[]> {
	const { sinceId } = parse(sinceInput, input);
	return ports.notifications.listSince(actor.id, sinceId, INBOX_LIMIT);
}

export function unreadCount(ports: NotificationPorts, actor: Actor): Promise<number> {
	return ports.notifications.unreadCount(actor.id);
}

export async function markRead(
	ports: NotificationPorts,
	actor: Actor,
	input: unknown
): Promise<void> {
	const { id, all } = parse(markReadInput, input);
	if (all) return ports.notifications.markAllRead(actor.id);
	if (id === undefined) return;
	if (!(await ports.notifications.markRead(actor.id, id))) {
		throw new AppError('not_found', 'Notification not found');
	}
}
