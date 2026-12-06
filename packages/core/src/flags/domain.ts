import type { Actor } from '../organizations/domain';

interface FlagDefinition {
	description: string;
	default: boolean;
	// 0-100, not 0-1.
	rollout?: number;
}

const FLAGS = {
	example_flag: {
		description: 'Reference flag - delete when you add your first real one.',
		default: false
	}
} as const satisfies Record<string, FlagDefinition>;

export type FlagKey = keyof typeof FLAGS;

export type Flags = Record<FlagKey, boolean>;

const flagKeys = Object.keys(FLAGS) as FlagKey[];

const defaultFlags: Flags = Object.fromEntries(
	flagKeys.map((key) => [key, FLAGS[key].default])
) as Flags;

export function isEnabled(flags: Flags | undefined, key: FlagKey): boolean {
	return flags?.[key] ?? FLAGS[key].default;
}

// Must stay stable across runtimes: flag rollouts bucket on it.
export function fnv1a(input: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

export function withinRollout(key: string, id: string, rollout: number): boolean {
	if (rollout <= 0) return false;
	if (rollout >= 100) return true;
	return fnv1a(`${key}:${id}`) % 100 < rollout;
}

export function rolloutFlags(actor: Actor | null): Flags {
	const flags = { ...defaultFlags };
	for (const key of flagKeys) {
		const def: FlagDefinition = FLAGS[key];
		if (typeof def.rollout === 'number' && actor) {
			flags[key] = withinRollout(key, actor.id, def.rollout);
		}
	}
	return flags;
}
