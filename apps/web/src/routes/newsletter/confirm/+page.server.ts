import { confirm } from '@template/core/newsletter/service';
import { AppError } from '@template/errors/app-error';
import { httpError } from '@template/errors/http';
import { requireCtx } from '#lib/server/container.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({ token: url.searchParams.get('token') });

// Confirm on POST only, so link scanners that prefetch the GET cannot subscribe someone.
export const actions: Actions = {
	default: async ({ locals, request }) => {
		try {
			await confirm(requireCtx(locals).newsletter, {
				token: (await request.formData()).get('token')
			});
			return { confirmed: true };
		} catch (e) {
			if (e instanceof AppError && e.code === 'invalid') return { confirmed: false };
			return httpError(e);
		}
	}
};
