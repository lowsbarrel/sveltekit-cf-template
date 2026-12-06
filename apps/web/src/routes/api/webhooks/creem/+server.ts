import { env, waitUntil } from 'cloudflare:workers';
import { handleWebhook } from '@template/core/billing/service';
import { apiError } from '@template/errors/http';
import { buildPorts } from '#lib/server/ports.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const { billing } = buildPorts(env, waitUntil).ports;
		const result = await handleWebhook(billing, await request.text(), request.headers);
		return Response.json({ received: true, ...result });
	} catch (e) {
		return apiError(e);
	}
};
