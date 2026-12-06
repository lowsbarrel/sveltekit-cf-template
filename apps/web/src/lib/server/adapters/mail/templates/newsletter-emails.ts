import * as m from '#lib/paraglide/messages.js';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { SITE } from '#lib/site.js';
import { buildEmail, type EmailContent } from './build';
import type { Locale } from '#lib/locale.js';

export function newsletterConfirmEmail(to: string, url: string): EmailContent {
	const locale: Locale = baseLocale;
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_newsletter_subject({}, o),
		heading: m.email_newsletter_heading({}, o),
		body: m.email_newsletter_body({ app: SITE.name }, o),
		cta: m.email_newsletter_cta({}, o)
	});
}
