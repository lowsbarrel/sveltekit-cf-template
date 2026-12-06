import { subscribe } from '@template/core/newsletter/service';
import { httpError } from '@template/errors/http';
import { env } from 'cloudflare:workers';
import { requireCtx } from '#lib/server/container.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	Response.json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? null });

export const POST: RequestHandler = async ({ locals, request, url }) => {
	const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
	const body: unknown = await request.json().catch(() => ({}));
	try {
		await subscribe(requireCtx(locals).newsletter, { origin: url.origin, ip }, body);
		return Response.json({ ok: true }, { status: 202 });
	} catch (e) {
		return httpError(e);
	}
};
