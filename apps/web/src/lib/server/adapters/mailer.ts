import { AppError } from '@template/errors/app-error';
import { log } from '@template/errors/log';
import type { Mailer } from '@template/core/mailers/ports';
import { baseLocale, isLocale } from '#lib/paraglide/runtime.js';
import type { Locale } from '#lib/locale.js';
import { planName } from '#lib/plan-display.js';
import { SITE } from '#lib/site.js';
import {
	changeEmailEmail,
	deleteAccountEmail,
	invitationEmail,
	magicLinkEmail,
	resetPasswordEmail,
	verifyEmail,
	welcomeEmail
} from './mail/templates/auth-emails';
import { BILLING_EMAILS } from './mail/templates/billing-emails';
import type { EmailContent } from './mail/templates/build';
import { newsletterConfirmEmail } from './mail/templates/newsletter-emails';

type MailerBindings = Pick<Env, 'EMAIL' | 'EMAIL_FROM' | 'EMAIL_DEBUG'>;

function maskEmail(address: string) {
	const [local, domain] = address.split('@');
	if (!local || !domain) return '***';
	return `${local.slice(0, 1)}***@${domain}`;
}

async function sendEmail(bindings: MailerBindings, message: EmailContent) {
	if (!bindings.EMAIL) {
		log.info('email_skipped', {
			to: maskEmail(message.to),
			subject: message.subject,
			...(bindings.EMAIL_DEBUG ? { body: message.text } : {})
		});
		return;
	}
	if (!bindings.EMAIL_FROM) {
		throw new AppError('internal', 'EMAIL_FROM is not set (vars in wrangler.jsonc)');
	}
	try {
		await bindings.EMAIL.send({ from: bindings.EMAIL_FROM, ...message });
	} catch (e) {
		throw new AppError(
			'internal',
			`email send failed: ${e instanceof Error ? e.message : String(e)}`
		);
	}
}

const localeOf = (locale: string | null): Locale => (isLocale(locale) ? locale : baseLocale);

export function workerMailer(bindings: MailerBindings): Mailer {
	return {
		sendResetPassword: ({ to, url, locale }) =>
			sendEmail(bindings, resetPasswordEmail(to, url, localeOf(locale))),
		sendVerifyEmail: ({ to, url, locale }) =>
			sendEmail(bindings, verifyEmail(to, url, localeOf(locale))),
		sendMagicLink: ({ to, url, locale }) =>
			sendEmail(bindings, magicLinkEmail(to, url, localeOf(locale))),
		sendDeleteAccount: ({ to, url, locale }) =>
			sendEmail(bindings, deleteAccountEmail(to, url, localeOf(locale))),
		sendChangeEmail: ({ to, newEmail, url, locale }) =>
			sendEmail(bindings, changeEmailEmail(to, newEmail, url, localeOf(locale))),
		sendWelcome: ({ to, name, url, locale }) =>
			sendEmail(bindings, welcomeEmail(to, name, url, localeOf(locale))),
		sendInvitation: ({ to, organization, inviter, url, locale }) =>
			sendEmail(bindings, invitationEmail(to, organization, inviter, url, localeOf(locale))),
		sendNewsletterConfirm: ({ to, url }) => sendEmail(bindings, newsletterConfirmEmail(to, url)),
		sendBillingNotice: ({ to, locale, notice, plan }) => {
			const lang = localeOf(locale);
			const name = planName(plan, { locale: lang });
			return sendEmail(bindings, BILLING_EMAILS[notice](to, name, `${SITE.url}/app/billing`, lang));
		}
	};
}
