import type { BillingNotice, Plan } from '../billing/domain';

export interface LinkMail {
	to: string;
	url: string;
	locale: string | null;
}

export interface ChangeEmailMail extends LinkMail {
	newEmail: string;
}

export interface WelcomeMail extends LinkMail {
	name: string;
}

export interface InvitationMail extends LinkMail {
	organization: string;
	inviter: string;
}

export interface BillingMail {
	to: string;
	locale: string | null;
	notice: BillingNotice;
	plan: Plan;
}
