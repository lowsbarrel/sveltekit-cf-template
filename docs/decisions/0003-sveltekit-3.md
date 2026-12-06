# 0003 SvelteKit 3 and #lib

Status: accepted

## Context

The app ran SvelteKit 2 with `$lib` aliases, `$app/environment`,
`env` from `cloudflare:workers` for bindings and a separate adapter config. Imports through
`$lib` are not resolvable by tools that do not run the Kit plugin, which
blocks dependency-cruiser and knip.

## Decision

- **SvelteKit 3**, configured in `sveltekit({...})` inside `vite.config.ts`;
  `tsconfig.json` extends `$app/tsconfig`.
- **`#lib/*.js`** through `package.json` `imports` replaces `$lib`, with an
  explicit extension (`.svelte` stays `.svelte`).
- **Bindings** come from `import { env, waitUntil } from 'cloudflare:workers'`,
  never `event.platform`.
- `$app/env` replaces `$app/environment`; `error(status, message, { code })`;
  `refreshAll` replaces `goto(..., { invalidateAll })`.

## Alternatives

| Option        | Why not                                                                        |
| ------------- | ------------------------------------------------------------------------------ |
| Stay on Kit 2 | `$lib` stays opaque to repo tooling; `env` from `cloudflare:workers` threading |

## Consequences

- Shared Vite plugins and Kit options (CSP) live in
  `packages/ui/src/kit/vite.ts`.
- Docs and skills use `#lib/...` paths.
