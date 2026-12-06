import type { RealtimeClaims } from '@template/core/realtime/domain';

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
	const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
	let s = '';
	for (const byte of b) s += String.fromCharCode(byte);
	return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
	const bin = atob(s.replaceAll('-', '+').replaceAll('_', '/'));
	const out = new Uint8Array(new ArrayBuffer(bin.length));
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

function hmacKey(secret: string) {
	return crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	);
}

export function realtimeTokens(secret: string) {
	return {
		async sign(claims: RealtimeClaims): Promise<string> {
			const payload = b64url(enc.encode(JSON.stringify(claims)));
			const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(payload));
			return `${payload}.${b64url(sig)}`;
		},
		async verify(token: string): Promise<RealtimeClaims | null> {
			const dot = token.indexOf('.');
			if (dot < 1) return null;
			const payload = token.slice(0, dot);
			let ok: boolean;
			try {
				ok = await crypto.subtle.verify(
					'HMAC',
					await hmacKey(secret),
					fromB64url(token.slice(dot + 1)),
					enc.encode(payload)
				);
			} catch {
				return null;
			}
			if (!ok) return null;
			try {
				const claims = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as RealtimeClaims;
				if (typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) return null;
				if (typeof claims.sub !== 'string' || typeof claims.room !== 'string') return null;
				return claims;
			} catch {
				return null;
			}
		}
	};
}
