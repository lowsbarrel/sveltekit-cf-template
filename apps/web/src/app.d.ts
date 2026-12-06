import type { Ctx } from '#lib/server/container.js';
import type { ExamplePayload } from '#lib/server/workflows/example.js';

type Session = Ctx['auth']['$Infer']['Session'];

declare global {
	namespace App {
		interface Locals {
			ctx: Ctx | null;
			user: Session['user'] | null;
			session: Session['session'] | null;
		}
	}

	interface Window {
		turnstile?: {
			render: (
				el: HTMLElement,
				opts: {
					sitekey: string;
					callback?: (token: string) => void;
					'expired-callback'?: () => void;
					'error-callback'?: () => void;
				}
			) => string;
			remove: (id: string) => void;
			reset: (id?: string) => void;
		};
	}

	interface __BaseEnv_Env {
		HYPERDRIVE_CACHED?: Hyperdrive | undefined;
		EXAMPLE_WORKFLOW?: Workflow<ExamplePayload> | undefined;
		KV?: KVNamespace | undefined;
		R2?: R2Bucket | undefined;
		AI?: Ai | undefined;
		R2_ACCESS_KEY_ID?: string | undefined;
		R2_SECRET_ACCESS_KEY?: string | undefined;
		R2_ACCOUNT_ID?: string | undefined;
		R2_BUCKET?: string | undefined;
		R2_PUBLIC_URL?: string | undefined;
		EMAIL?: SendEmail | undefined;
		EMAIL_FROM?: string | undefined;
		TURNSTILE_SITE_KEY?: string | undefined;
		TURNSTILE_SECRET_KEY?: string | undefined;
		CREEM_PRODUCT_PRO?: string | undefined;
		CREEM_PRODUCT_TEAM?: string | undefined;
		CREEM_PRODUCT_LIFETIME?: string | undefined;
		PUBLIC_POSTHOG_KEY?: string | undefined;
		PUBLIC_POSTHOG_HOST?: string | undefined;
		REALTIME_SECRET?: string | undefined;
		PUBLIC_REALTIME_URL?: string | undefined;
	}
}
export {};
