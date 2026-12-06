import type { OrganizationPorts } from '../organizations/ports';
import type { RealtimeClaims } from './domain';

interface RealtimeTokens {
	sign(claims: RealtimeClaims): Promise<string>;
}

export interface RealtimePorts {
	tokens: RealtimeTokens | null;
	url: string | null;
	organizations: OrganizationPorts;
}
