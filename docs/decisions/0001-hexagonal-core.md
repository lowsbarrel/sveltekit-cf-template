# 0001 Hexagonal core with ports and adapters

Status: accepted

## Context

Use cases lived in `app/src/lib/server/<feature>/service.ts` next to Drizzle,
better-auth and bindings. A service received `Ctx` (a Drizzle client) and queried
tables directly, so a rule could not be tested without Postgres and workerd, and
nothing stopped a service from reaching `env` from `cloudflare:workers`. Portability was checked
after the fact by a CI job that built with `adapter-node`.

## Decision

- **Use cases live in `packages/core`** (`@template/core`), one directory per
  feature with fixed files: `domain.ts`, `ports.ts`, `validation.ts`,
  `service.ts`. A use case is `fn(ports, actor, input: unknown)`; it parses,
  authorizes and throws `AppError`.
- **Core imports no infrastructure**: no Drizzle, better-auth, `cloudflare:*`,
  `@sveltejs/kit`, `$app/*` or `#lib`. Errors, parsing and logging come from
  `@template/errors`.
- **Adapters live in `apps/web/src/lib/server/`**: `adapters/*` for SDKs and
  bindings, `db/repositories/*` for Drizzle. `ports.ts` (`buildPorts(bindings, defer)`) is
  the composition root; `container.ts` adds auth and origin to make `Ctx`.
- **Routes are adapters**: `requireCtx`, `actorFromLocals`, one use case,
  `failFrom` or `httpError`.
- **dependency-cruiser enforces it** (`bun run check:deps`).

## Alternatives

| Option                              | Why not                                                             |
| ----------------------------------- | ------------------------------------------------------------------- |
| Keep services in the app with `Ctx` | Rules need a database to test; layering held only by review         |
| `adapter-node` portability job      | Proves the build boots elsewhere, not that core is free of bindings |
| A DI container                      | One `buildPorts` function wires everything with plain objects       |

## Consequences

- Rules and authorization are tested in the `node` Vitest project with fake
  ports; workerd specs cover repositories and wiring.
- The `adapter-node` build and the CI `portability` job are deleted.
- Adding a feature touches core, a repository, `buildPorts` and a route
  ([adding-features](../guides/adding-features.md)).
