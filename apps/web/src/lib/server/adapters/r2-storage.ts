import { AppError } from '@template/errors/app-error';
import { assertSafeKey } from '@template/core/storage/domain';
import type { FileStore } from '@template/core/storage/ports';
import { AwsClient } from 'aws4fetch';

type R2Bindings = Pick<
	Env,
	'R2_ACCESS_KEY_ID' | 'R2_SECRET_ACCESS_KEY' | 'R2_ACCOUNT_ID' | 'R2_BUCKET' | 'R2_PUBLIC_URL'
>;

// R2 over its S3 API (not a binding) so browsers can upload straight to presigned URLs.
export function r2Storage(bindings: R2Bindings): FileStore | null {
	const { R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ACCOUNT_ID, R2_BUCKET } = bindings;
	if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_ACCOUNT_ID || !R2_BUCKET) return null;
	const aws = new AwsClient({
		accessKeyId: R2_ACCESS_KEY_ID,
		secretAccessKey: R2_SECRET_ACCESS_KEY,
		service: 's3',
		region: 'auto'
	});
	const base = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`;
	const objectUrl = (key: string) => {
		assertSafeKey(key);
		return `${base}/${key}`;
	};

	async function presign(key: string, method: 'GET' | 'PUT', expiresIn: number, type?: string) {
		const url = new URL(objectUrl(key));
		url.searchParams.set('X-Amz-Expires', String(expiresIn));
		const headers: Record<string, string> = type ? { 'content-type': type } : {};
		const signed = await aws.sign(new Request(url, { method, headers }), {
			aws: { signQuery: true, ...(type ? { allHeaders: true } : {}) }
		});
		return signed.url;
	}

	return {
		publicUrl: bindings.R2_PUBLIC_URL ? bindings.R2_PUBLIC_URL.replace(/\/+$/, '') : null,
		presignUpload: (key, { contentType, expiresIn = 600 } = {}) =>
			presign(key, 'PUT', expiresIn, contentType),
		presignDownload: (key, { expiresIn = 3600 } = {}) => presign(key, 'GET', expiresIn),
		async head(key) {
			const res = await aws.fetch(new Request(objectUrl(key), { method: 'HEAD' }));
			if (res.status === 404) return null;
			if (!res.ok) throw new AppError('internal', `R2 HEAD failed (${res.status})`);
			const length = res.headers.get('content-length');
			return {
				size: length ? Number(length) : 0,
				contentType: res.headers.get('content-type'),
				etag: res.headers.get('etag')?.replaceAll('"', '') ?? null
			};
		},
		async put(key, body, { contentType } = {}) {
			const headers: Record<string, string> = contentType ? { 'content-type': contentType } : {};
			const res = await aws.fetch(new Request(objectUrl(key), { method: 'PUT', body, headers }));
			if (!res.ok) throw new AppError('internal', `R2 PUT failed (${res.status})`);
		},
		async delete(key) {
			const res = await aws.fetch(new Request(objectUrl(key), { method: 'DELETE' }));
			if (!res.ok && res.status !== 404) {
				throw new AppError('internal', `R2 DELETE failed (${res.status})`);
			}
		},
		async list(prefix) {
			const keys: string[] = [];
			let token: string | undefined;
			do {
				const url = new URL(`${base}/`);
				url.searchParams.set('list-type', '2');
				url.searchParams.set('prefix', prefix);
				if (token) url.searchParams.set('continuation-token', token);
				const res = await aws.fetch(new Request(url, { method: 'GET' }));
				if (!res.ok) throw new AppError('internal', `R2 list failed (${res.status})`);
				const xml = await res.text();
				for (const [, key] of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) if (key) keys.push(key);
				token = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1];
			} while (token);
			return keys;
		}
	};
}
