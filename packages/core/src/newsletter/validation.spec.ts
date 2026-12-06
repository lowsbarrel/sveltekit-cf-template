import { describe, expect, it } from 'vitest';
import { subscribeInput } from './validation';

describe('subscribeInput', () => {
	it('trims and lowercases the email', () => {
		const parsed = subscribeInput.parse({ email: '  Reader@Example.COM ' });
		expect(parsed.email).toBe('reader@example.com');
	});

	it('rejects malformed addresses', () => {
		expect(subscribeInput.safeParse({ email: 'not-an-email' }).success).toBe(false);
		expect(subscribeInput.safeParse({ email: '' }).success).toBe(false);
	});

	it('rejects addresses longer than 254 chars', () => {
		const long = `${'a'.repeat(250)}@x.com`;
		expect(subscribeInput.safeParse({ email: long }).success).toBe(false);
	});

	it('ignores a non-string captcha token', () => {
		expect(subscribeInput.parse({ email: 'a@b.co', turnstileToken: 42 }).turnstileToken).toBe(
			undefined
		);
	});
});
