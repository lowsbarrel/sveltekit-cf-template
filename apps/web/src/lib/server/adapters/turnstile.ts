import type { CaptchaVerifier } from '@template/core/newsletter/ports';
import { AppError } from '@template/errors/app-error';

export function turnstile(bindings: Pick<Env, 'TURNSTILE_SECRET_KEY'>): CaptchaVerifier {
	return {
		async verify(token, ip) {
			const secret = bindings.TURNSTILE_SECRET_KEY;
			if (!secret) return;
			if (!token) throw new AppError('invalid', 'Captcha required');
			const body = new FormData();
			body.append('secret', secret);
			body.append('response', token);
			body.append('remoteip', ip);
			const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
				method: 'POST',
				body
			});
			const data = await res.json<{ success: boolean }>();
			if (!data.success) throw new AppError('invalid', 'Captcha verification failed');
		}
	};
}
