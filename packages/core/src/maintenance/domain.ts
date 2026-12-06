const DAY = 86_400_000;
const NOTIFICATION_RETENTION_DAYS = 90;
const WEBHOOK_EVENT_RETENTION_DAYS = 30;

export interface PurgeResult {
	sessions: number;
	verifications: number;
	notifications: number;
	webhookEvents: number;
}

export interface PurgeCutoffs {
	now: Date;
	notificationsBefore: Date;
	webhookEventsBefore: Date;
}

export function purgeCutoffs(now: Date): PurgeCutoffs {
	return {
		now,
		notificationsBefore: new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * DAY),
		webhookEventsBefore: new Date(now.getTime() - WEBHOOK_EVENT_RETENTION_DAYS * DAY)
	};
}
