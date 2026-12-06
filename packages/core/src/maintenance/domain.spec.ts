import { describe, expect, it } from 'vitest';
import { purgeCutoffs } from './domain';

describe('purgeCutoffs', () => {
	it('keeps notifications 90 days and webhook events 30 days', () => {
		const now = new Date('2026-04-01T00:00:00Z');
		expect(purgeCutoffs(now)).toEqual({
			now,
			notificationsBefore: new Date('2026-01-01T00:00:00Z'),
			webhookEventsBefore: new Date('2026-03-02T00:00:00Z')
		});
	});
});
