import type { AnalyticsEvent } from './domain';
import type { Analytics } from './ports';

export function captureIfConsented(
	analytics: Analytics,
	consent: boolean,
	event: AnalyticsEvent
): void {
	if (consent) analytics.capture(event);
}
