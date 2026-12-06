# Feature flags

Flags decouple **deploying** code from **releasing** it. Ship a feature dark, then
turn it on for a slice of users - no revert, instant off-switch. On this stack
that's how you promote safely, instead of gating merges behind a release branch.

## The shape

- **Vocabulary - `packages/core/src/flags/domain.ts`.** Every flag is declared once here (key,
  `description`, `default`, optional `rollout`). Client- and server-safe, no
  secrets. `FlagKey` is derived from the object, so it can't drift.
- **Evaluation - `packages/core/src/flags/{ports,service}.ts`.** A `FlagProvider` port
  resolves the declared flags for a request. The default (`rolloutFlags` in `domain.ts`,
  wired in `apps/web/src/lib/server/ports.ts`) needs no vendor: it returns each flag's
  `default`, and for flags with a `rollout` it enables a **deterministic** slice keyed
  on the actor id (an actor never flip-flops as you raise the percentage).
- **Wiring.** `apps/web/src/routes/app/+layout.server.ts` calls `resolveFlags` and returns
  `flags` in the layout data, so any authed page or component can read them.

## Using a flag

In a component:

```svelte
<script lang="ts">
	import { page } from '$app/state';
	import { isEnabled } from '@template/core/flags/domain';
</script>

{#if isEnabled(page.data.flags, 'example_flag')}
	<NewThing />
{/if}
```

On the server, where you have an actor:

```ts
const flags = await resolveFlags(ctx.flags, actor);
if (flags.example_flag) {
	// ...
}
```

## Rolling out

1. Declare the flag with `default: false` and merge - it ships dark.
2. Add `rollout: 10` in `packages/core/src/flags/domain.ts` and deploy - 10% of actors (a stable slice).
3. Raise to `50`, then `100`. Delete the flag once it's on for everyone.

## Swapping in a provider (runtime flips)

The default resolves flags from code, so changing a rollout is an edit + deploy.
For runtime control - flip without deploying, per-org targeting, experiments -
implement `FlagProvider` against LaunchDarkly / Statsig / Unleash / your own store
as an adapter and wire it into the flags ports in `apps/web/src/lib/server/ports.ts`.
SDK keys come from `env` there. Nothing else changes: callers
still use `resolveFlags` / `isEnabled`.
