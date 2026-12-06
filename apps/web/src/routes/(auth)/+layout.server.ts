import { env } from 'cloudflare:workers';
import { authMethods } from '#lib/server/auth-methods.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({
	methods: authMethods(env),
	turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? null
});
