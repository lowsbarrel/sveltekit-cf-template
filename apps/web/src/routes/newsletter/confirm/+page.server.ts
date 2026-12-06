import { confirm } from '@template/core/newsletter/service';
import { AppError } from '@template/errors/app-error';
import { httpError } from '@template/errors/http';
import { requireCtx } from '#lib/server/container.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	try {
		await confirm(requireCtx(locals).newsletter, { token: url.searchParams.get('token') });
		return { confirmed: true };
	} catch (e) {
		if (e instanceof AppError && e.code === 'invalid') return { confirmed: false };
		return httpError(e);
	}
};
