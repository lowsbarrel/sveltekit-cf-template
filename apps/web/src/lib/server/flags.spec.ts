import { resolveFlags } from '@template/core/flags/service';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { buildPorts } from './ports';

const { ports } = buildPorts(env);

describe('resolveFlags', () => {
	it('returns code defaults when no rollout applies', async () => {
		const flags = await resolveFlags(ports.flags, { id: 'user-1' });
		expect(flags.example_flag).toBe(false);
	});
});
