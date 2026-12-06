import { AppError } from '@template/errors/app-error';
import { describe, expect, it } from 'vitest';
import { assertSafeKey, assertUploadWithin } from './domain';

describe('assertSafeKey', () => {
	it('accepts a nested key', () => {
		expect(() => {
			assertSafeKey('avatars/user-1');
		}).not.toThrow();
	});

	it('rejects keys that would escape the actor prefix', () => {
		for (const key of [
			'user-1/../user-2/secret.png',
			'../bucket/x',
			'a/b?x=1',
			'a#b',
			'/abs',
			'a\nb',
			''
		]) {
			expect(() => {
				assertSafeKey(key);
			}).toThrow(AppError);
		}
	});
});

describe('assertUploadWithin', () => {
	const policy = { allowedTypes: ['image/png', 'image/jpeg'], maxBytes: 1000 };

	it('accepts a file inside the policy', () => {
		expect(() => {
			assertUploadWithin({ contentType: 'image/png', size: 1000 }, policy);
		}).not.toThrow();
	});

	it('rejects a disallowed content type', () => {
		expect(() => {
			assertUploadWithin({ contentType: 'application/pdf', size: 10 }, policy);
		}).toThrow(AppError);
	});

	it('rejects a file over the byte cap', () => {
		expect(() => {
			assertUploadWithin({ contentType: 'image/png', size: 1001 }, policy);
		}).toThrow(AppError);
	});

	it('rejects missing type or size when the policy constrains them', () => {
		expect(() => {
			assertUploadWithin({ size: 10 }, policy);
		}).toThrow(AppError);
		expect(() => {
			assertUploadWithin({ contentType: 'image/png' }, policy);
		}).toThrow(AppError);
	});
});
