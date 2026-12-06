import { building } from '$app/env';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { handleError } from '@template/errors/http';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { env } from 'cloudflare:workers';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { createCtx } from '#lib/server/container.js';
import { installTrace, withTrace } from '#lib/server/adapters/trace.js';
import { rateLimiter } from '#lib/server/adapters/rate-limit.js';

export { handleError };

const SECURITY_HEADERS: Record<string, string> = {
	'x-frame-options': 'DENY',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()',
	'strict-transport-security': 'max-age=31536000'
};

const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	return response;
};

const handleRateLimit: Handle = async ({ event, resolve }) => {
	if (building || event.url.pathname.startsWith('/api/webhooks/')) return resolve(event);
	const limit = rateLimiter(env.RATE_LIMITER);
	if (!(await limit(event.request.headers.get('cf-connecting-ip') ?? 'unknown'))) {
		return Response.json(
			{ message: 'Too many requests', code: 'rate_limited' },
			{ status: 429, headers: { 'retry-after': '60' } }
		);
	}
	return resolve(event);
};

const handleAuth: Handle = async ({ event, resolve }) => {
	event.locals.ctx = null;
	event.locals.user = null;
	event.locals.session = null;
	const { pathname } = event.url;
	if (building || pathname === '/api/health' || pathname.startsWith('/api/webhooks/'))
		return resolve(event);

	const ctx = createCtx(event.url.origin);
	event.locals.ctx = ctx;
	const sessionData = await ctx.auth.api.getSession({ headers: event.request.headers });
	if (sessionData) {
		event.locals.user = sessionData.user;
		event.locals.session = sessionData.session;
	}
	return svelteKitHandler({ event, resolve, auth: ctx.auth, building });
};

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ locale }) =>
		resolve(event, {
			transformPageChunk: ({ html }) => html.replace('%paraglide.lang%', locale)
		})
	);

// The kit bundle carries its own copy of the logger, so the request trace is installed here, not in worker.ts.
installTrace();

const handleTrace: Handle = ({ event, resolve }) =>
	withTrace(event.request.headers.get('cf-ray'), {}, () => resolve(event));

export const handle = sequence(
	handleTrace,
	handleSecurityHeaders,
	handleRateLimit,
	handleAuth,
	handleParaglide
);
