import { AppError } from '@template/errors/app-error';

export interface UploadPolicy {
	allowedTypes?: readonly string[];
	maxBytes?: number;
}

export interface ObjectMeta {
	size: number;
	contentType: string | null;
	etag: string | null;
}

export function assertSafeKey(key: string): void {
	const invalid =
		key.length === 0 ||
		key.length > 1024 ||
		key.startsWith('/') ||
		/[?#\\]|[^\x20-\uffff]/.test(key) ||
		key.split('/').some((seg) => seg === '' || seg === '.' || seg === '..');
	if (invalid) throw new AppError('invalid', 'Invalid storage key');
}

export function assertUploadWithin(
	file: { contentType?: string | null; size?: number | null },
	{ allowedTypes, maxBytes }: UploadPolicy
): void {
	if (allowedTypes && (!file.contentType || !allowedTypes.includes(file.contentType))) {
		throw new AppError('invalid', 'Unsupported file type');
	}
	if (maxBytes != null && (file.size == null || file.size > maxBytes)) {
		throw new AppError('invalid', 'File is too large');
	}
}
