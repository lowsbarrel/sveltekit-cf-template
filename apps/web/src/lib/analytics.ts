import { browser } from '$app/env';
import { PUBLIC_POSTHOG_KEY, PUBLIC_POSTHOG_HOST } from '$app/env/public';
import type { PostHog } from 'posthog-js';

const KEY = PUBLIC_POSTHOG_KEY;
const HOST = PUBLIC_POSTHOG_HOST?.trim() ? PUBLIC_POSTHOG_HOST : 'https://us.i.posthog.com';

export const analyticsEnabled = Boolean(KEY);

let client: PostHog | null = null;

export async function initAnalytics(): Promise<void> {
	if (!browser || !KEY || client) return;
	const posthog = (await import('posthog-js')).default;
	posthog.init(KEY, {
		api_host: HOST,
		person_profiles: 'identified_only',
		capture_pageview: true,
		capture_pageleave: true
	});
	client = posthog;
}

export function identifyUser(id: string, email?: string): void {
	client?.identify(id, email ? { email } : undefined);
}

export function resetAnalytics(): void {
	client?.reset();
}

export function captureEvent(event: string, properties?: Record<string, unknown>): void {
	client?.capture(event, properties);
}
