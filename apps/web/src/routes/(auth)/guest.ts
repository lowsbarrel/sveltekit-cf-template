import { redirect } from '@sveltejs/kit';
import { safeNext } from '#lib/utils/redirect.js';

export function redirectSignedIn({ locals, url }: { locals: App.Locals; url: URL }) {
	if (locals.user) redirect(302, safeNext(url.searchParams.get('next')));
}
