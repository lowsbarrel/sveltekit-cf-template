import type { Actor } from '../organizations/domain';
import type { Flags } from './domain';
import type { FlagPorts } from './ports';

export async function resolveFlags(ports: FlagPorts, actor: Actor | null): Promise<Flags> {
	return ports.flags.resolve(actor);
}
