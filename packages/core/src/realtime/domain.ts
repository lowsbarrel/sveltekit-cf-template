export const TOKEN_TTL_S = 60;

export interface RealtimeClaims {
	sub: string;
	room: string;
	exp: number;
}

export interface RealtimeGrant {
	token: string;
	url: string | null;
	room: string;
}
