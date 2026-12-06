import type { BillingMail, ChangeEmailMail, InvitationMail, LinkMail, WelcomeMail } from './domain';

export interface Mailer {
	sendResetPassword(mail: LinkMail): Promise<void>;
	sendVerifyEmail(mail: LinkMail): Promise<void>;
	sendMagicLink(mail: LinkMail): Promise<void>;
	sendDeleteAccount(mail: LinkMail): Promise<void>;
	sendChangeEmail(mail: ChangeEmailMail): Promise<void>;
	sendWelcome(mail: WelcomeMail): Promise<void>;
	sendInvitation(mail: InvitationMail): Promise<void>;
	sendBillingNotice(mail: BillingMail): Promise<void>;
	sendNewsletterConfirm(mail: Pick<LinkMail, 'to' | 'url'>): Promise<void>;
}
