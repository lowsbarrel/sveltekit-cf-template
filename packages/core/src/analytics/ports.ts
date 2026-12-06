import type { AnalyticsEvent } from './domain';

export interface Analytics {
	capture(event: AnalyticsEvent): void;
}
