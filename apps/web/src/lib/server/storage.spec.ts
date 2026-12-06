import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { r2Storage } from './adapters/r2-storage';

const files = r2Storage({
	R2_ACCOUNT_ID: 'acct',
	R2_BUCKET: 'files',
	R2_ACCESS_KEY_ID: 'test-key',
	R2_SECRET_ACCESS_KEY: 'test-secret'
});

describe('r2Storage', () => {
	it('is absent without the S3 credential vars and present with them', () => {
		expect(r2Storage(env)).toBeNull();
		expect(files).not.toBeNull();
		expect(files?.publicUrl).toBeNull();
	});

	it('signs an upload URL scoped to exactly one key', async () => {
		const url = new URL((await files?.presignUpload('user-1/avatar.png')) ?? '');
		expect(url.hostname).toBe('acct.r2.cloudflarestorage.com');
		expect(url.pathname).toBe('/files/user-1/avatar.png');
		expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
		expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]+$/);
	});

	it('binds the content type into the signature when given', async () => {
		const url = new URL(
			(await files?.presignUpload('user-1/avatar.png', { contentType: 'image/png' })) ?? ''
		);
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
	});

	it('download and upload signatures differ (method is signed)', async () => {
		const up = new URL((await files?.presignUpload('k', { expiresIn: 60 })) ?? '');
		const down = new URL((await files?.presignDownload('k', { expiresIn: 60 })) ?? '');
		expect(up.searchParams.get('X-Amz-Signature')).not.toBe(
			down.searchParams.get('X-Amz-Signature')
		);
	});

	it('rejects keys that would escape the actor prefix', async () => {
		for (const key of ['user-1/../user-2/secret.png', '../bucket/x', 'a/b?x=1', 'a#b', '/abs']) {
			await expect(files?.presignDownload(key)).rejects.toMatchObject({ code: 'invalid' });
		}
	});

	it('trims trailing slashes off the public URL', () => {
		const publicFiles = r2Storage({
			R2_ACCOUNT_ID: 'acct',
			R2_BUCKET: 'files',
			R2_ACCESS_KEY_ID: 'test-key',
			R2_SECRET_ACCESS_KEY: 'test-secret',
			R2_PUBLIC_URL: 'https://cdn.example.com//'
		});
		expect(publicFiles?.publicUrl).toBe('https://cdn.example.com');
	});
});
