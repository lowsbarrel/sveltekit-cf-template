import { describe, expect, it } from 'vitest';
import type { AnalyticsEvent } from './domain';
import { captureIfConsented } from './service';

const serverEvent = { event: 'checkout_started', distinctId: 'user-1' };

function spyAnalytics() {
	const captured: AnalyticsEvent[] = [];
	return { captured, analytics: { capture: (event: AnalyticsEvent) => void captured.push(event) } };
}

describe('captureIfConsented', () => {
	it('schedules no capture when consent was not granted', () => {
		const { analytics, captured } = spyAnalytics();
		captureIfConsented(analytics, false, serverEvent);
		expect(captured).toHaveLength(0);
	});

	it('schedules the capture when consent was granted', () => {
		const { analytics, captured } = spyAnalytics();
		captureIfConsented(analytics, true, serverEvent);
		expect(captured).toEqual([serverEvent]);
	});
});
