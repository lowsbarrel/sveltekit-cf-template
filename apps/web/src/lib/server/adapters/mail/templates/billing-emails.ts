import * as m from '#lib/paraglide/messages.js';
import { buildEmail } from './build';
import type { Locale } from '#lib/locale.js';
import type { BillingNotice } from '@template/core/billing/domain';
import type { EmailContent } from './build';

function billingActiveEmail(to: string, plan: string, url: string, locale: Locale): EmailContent {
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_billing_active_subject({ plan }, o),
		heading: m.email_billing_active_heading({ plan }, o),
		body: m.email_billing_active_body({ plan }, o),
		cta: m.email_billing_active_cta({}, o)
	});
}

function billingRenewedEmail(to: string, plan: string, url: string, locale: Locale): EmailContent {
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_billing_renewed_subject({ plan }, o),
		heading: m.email_billing_renewed_heading({ plan }, o),
		body: m.email_billing_renewed_body({ plan }, o),
		cta: m.email_billing_renewed_cta({}, o)
	});
}

function billingCanceledEmail(to: string, plan: string, url: string, locale: Locale): EmailContent {
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_billing_canceled_subject({}, o),
		heading: m.email_billing_canceled_heading({}, o),
		body: m.email_billing_canceled_body({ plan }, o),
		cta: m.email_billing_canceled_cta({}, o)
	});
}

function billingPaymentFailedEmail(
	to: string,
	plan: string,
	url: string,
	locale: Locale
): EmailContent {
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_billing_payment_failed_subject({}, o),
		heading: m.email_billing_payment_failed_heading({}, o),
		body: m.email_billing_payment_failed_body({ plan }, o),
		cta: m.email_billing_payment_failed_cta({}, o)
	});
}

function billingLifetimeEmail(to: string, plan: string, url: string, locale: Locale): EmailContent {
	const o = { locale };
	return buildEmail(to, url, locale, {
		subject: m.email_billing_lifetime_subject({ plan }, o),
		heading: m.email_billing_lifetime_heading({ plan }, o),
		body: m.email_billing_lifetime_body({ plan }, o),
		cta: m.email_billing_lifetime_cta({}, o)
	});
}

export const BILLING_EMAILS: Record<
	BillingNotice,
	(to: string, plan: string, url: string, locale: Locale) => EmailContent
> = {
	active: billingActiveEmail,
	renewed: billingRenewedEmail,
	canceled: billingCanceledEmail,
	payment_failed: billingPaymentFailedEmail,
	lifetime: billingLifetimeEmail
};
