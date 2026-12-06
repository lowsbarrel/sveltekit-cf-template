import type { ObjectMeta } from './domain';

export interface FileStore {
	publicUrl: string | null;
	presignUpload(
		key: string,
		options?: { contentType?: string; expiresIn?: number }
	): Promise<string>;
	presignDownload(key: string, options?: { expiresIn?: number }): Promise<string>;
	head(key: string): Promise<ObjectMeta | null>;
	put(key: string, body: string, options?: { contentType?: string }): Promise<void>;
	delete(key: string): Promise<void>;
	list(prefix: string): Promise<string[]>;
}
