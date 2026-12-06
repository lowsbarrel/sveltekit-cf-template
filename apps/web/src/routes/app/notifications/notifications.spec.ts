import { notify } from '@template/core/notifications/service';
import { describe, expect, it, vi } from 'vitest';
import { ports, seededUserId } from '../../../../tests/seed-users';
import { GET } from './+server';

vi.mock('$app/server', () => ({}));

const userId = seededUserId();

const event = () =>
	({ locals: { user: { id: userId() }, ctx: ports } }) as unknown as Parameters<typeof GET>[0];

interface Inbox {
	notifications: { id: number }[];
	latestId: number;
}

describe('GET /app/notifications cursor', () => {
	it('resumes the stream from the newest inbox row', async () => {
		const first = await notify(ports.notifications, userId(), {
			bodyKey: 'notif_note_created',
			params: {}
		});
		const second = await notify(ports.notifications, userId(), {
			bodyKey: 'notif_note_created',
			params: {}
		});

		const body = await (await GET(event())).json<Inbox>();

		expect(body.notifications.map((n) => n.id)).toEqual([second.id, first.id]);
		expect(body.latestId).toBe(second.id);
	});

	it('leaves a later refresh row for the stream instead of skipping it', async () => {
		const message = await notify(ports.notifications, userId(), {
			bodyKey: 'notif_note_created',
			params: {}
		});
		const refresh = await notify(ports.notifications, userId(), {
			kind: 'refresh',
			params: { invalidate: 'app:notes' }
		});

		const body = await (await GET(event())).json<Inbox>();

		expect(body.notifications.map((n) => n.id)).toEqual([message.id]);
		expect(body.latestId).toBeLessThan(refresh.id);
	});

	it('falls back to the newest id when the inbox is empty', async () => {
		const refresh = await notify(ports.notifications, userId(), { kind: 'refresh', params: {} });

		const body = await (await GET(event())).json<Inbox>();

		expect(body.notifications).toEqual([]);
		expect(body.latestId).toBe(refresh.id);
	});
});
