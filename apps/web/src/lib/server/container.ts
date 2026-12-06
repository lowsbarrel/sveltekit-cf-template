import { getRequestEvent } from '$app/server';
import { AppError } from '@template/errors/app-error';
import { env, waitUntil } from 'cloudflare:workers';
import { createAuth, type Auth } from './adapters/auth';
import { buildPorts, type Ports } from './ports';

export interface Ctx extends Ports {
	auth: Auth;
	origin: string;
}

export function requireCtx(locals: App.Locals): Ctx {
	if (!locals.ctx) throw new AppError('internal', 'no request context');
	return locals.ctx;
}

export function createCtx(origin: string): Ctx {
	const { db, ports } = buildPorts(env, waitUntil);
	return {
		...ports,
		origin,
		auth: createAuth(env, db, ports, { baseURL: origin, getRequestEvent, waitUntil })
	};
}
