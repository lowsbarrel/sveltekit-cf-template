import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import type { Actor } from '../organizations/domain';
import { requireMember } from '../organizations/service';
import { TOKEN_TTL_S, type RealtimeClaims, type RealtimeGrant } from './domain';
import type { RealtimePorts } from './ports';
import { mintTokenInput } from './validation';

export async function mintRealtimeToken(
	ports: RealtimePorts,
	actor: Actor,
	input: unknown
): Promise<RealtimeGrant> {
	const { organizationId, room } = parse(mintTokenInput, input);
	if (!ports.tokens) throw new AppError('internal', 'REALTIME_SECRET is not set');
	await requireMember(ports.organizations, actor, organizationId);
	const claims: RealtimeClaims = {
		sub: actor.id,
		room: `${organizationId}:${room}`,
		exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S
	};
	return { token: await ports.tokens.sign(claims), url: ports.url, room: claims.room };
}
