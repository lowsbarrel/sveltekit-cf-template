import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import { CONFIRM_TTL_MS, sha256Hex } from './domain';
import type { NewsletterPorts } from './ports';
import { confirmInput, subscribeInput } from './validation';

const INVALID_LINK = 'Invalid or expired confirmation link';

export async function subscribe(
	ports: NewsletterPorts,
	request: { origin: string; ip: string },
	input: unknown
): Promise<void> {
	const { email, turnstileToken } = parse(subscribeInput, input);
	await ports.captcha.verify(turnstileToken, request.ip);
	if (!(await ports.rateLimit(`newsletter:${request.ip}`))) {
		throw new AppError('rate_limited', 'Too many requests');
	}
	if ((await ports.newsletter.statusOf(email)) === 'confirmed') return;

	const token = [...crypto.getRandomValues(new Uint8Array(32))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	await ports.newsletter.upsertPending(
		email,
		await sha256Hex(token),
		new Date(Date.now() + CONFIRM_TTL_MS)
	);
	ports.defer(
		ports.mailer.sendNewsletterConfirm({
			to: email,
			url: `${request.origin}/newsletter/confirm?token=${token}`
		})
	);
}

export async function confirm(ports: NewsletterPorts, input: unknown): Promise<void> {
	const result = confirmInput.safeParse(input);
	if (!result.success) throw new AppError('invalid', INVALID_LINK);
	const row = await ports.newsletter.findByTokenHash(await sha256Hex(result.data.token));
	if (!row) throw new AppError('invalid', INVALID_LINK);
	if (row.status === 'confirmed') return;
	if (row.confirmTokenExpiresAt && row.confirmTokenExpiresAt.getTime() < Date.now()) {
		throw new AppError('invalid', INVALID_LINK);
	}
	await ports.newsletter.confirm(row.id, new Date());
}
