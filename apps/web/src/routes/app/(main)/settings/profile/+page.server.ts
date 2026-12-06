import { uploadEnabled } from '@template/core/accounts/service';
import { requireCtx } from '#lib/server/container.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	uploadEnabled: uploadEnabled(requireCtx(locals).accounts)
});
