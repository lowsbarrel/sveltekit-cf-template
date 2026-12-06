import type { Mailer } from '../mailers/ports';
import type { NewsletterSubscriber } from './domain';

export interface NewsletterRepository {
	statusOf(email: string): Promise<string | null>;
	upsertPending(
		email: string,
		confirmTokenHash: string,
		confirmTokenExpiresAt: Date
	): Promise<void>;
	findByTokenHash(hash: string): Promise<NewsletterSubscriber | null>;
	confirm(id: number, at: Date): Promise<void>;
}

export interface CaptchaVerifier {
	verify(token: string | undefined, ip: string): Promise<void>;
}

export interface NewsletterPorts {
	newsletter: NewsletterRepository;
	mailer: Mailer;
	captcha: CaptchaVerifier;
	rateLimit(key: string): Promise<boolean>;
	defer(task: Promise<unknown>): void;
}
