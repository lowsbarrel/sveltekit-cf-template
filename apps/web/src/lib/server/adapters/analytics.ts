import type { Analytics } from '@template/core/analytics/ports';
import { log } from '@template/errors/log';

type AnalyticsBindings = Pick<Env, 'PUBLIC_POSTHOG_KEY' | 'PUBLIC_POSTHOG_HOST'>;

export function posthogAnalytics(
	bindings: AnalyticsBindings,
	defer: (task: Promise<unknown>) => void
): Analytics {
	const key = bindings.PUBLIC_POSTHOG_KEY;
	const host = bindings.PUBLIC_POSTHOG_HOST?.trim()
		? bindings.PUBLIC_POSTHOG_HOST
		: 'https://us.i.posthog.com';
	return {
		capture({ event, distinctId, properties }) {
			if (!key) return;
			defer(
				fetch(`${host}/capture/`, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						api_key: key,
						event,
						distinct_id: distinctId,
						properties,
						timestamp: new Date().toISOString()
					})
				}).catch((error: unknown) => {
					log.error('analytics_capture_failed', { name: event, error });
				})
			);
		}
	};
}
