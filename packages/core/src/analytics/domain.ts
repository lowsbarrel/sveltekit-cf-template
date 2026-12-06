export interface AnalyticsEvent {
	event: string;
	distinctId: string;
	properties?: Record<string, unknown>;
}
