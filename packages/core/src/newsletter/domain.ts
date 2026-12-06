export const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;

export interface NewsletterSubscriber {
	id: number;
	status: string;
	confirmTokenExpiresAt: Date | null;
}

export async function sha256Hex(input: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
