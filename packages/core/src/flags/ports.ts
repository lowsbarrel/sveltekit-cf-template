import type { Actor } from '../organizations/domain';
import type { Flags } from './domain';

export interface FlagProvider {
	resolve(actor: Actor | null): Flags | Promise<Flags>;
}

export interface FlagPorts {
	flags: FlagProvider;
}
