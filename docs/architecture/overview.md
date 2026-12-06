# Architecture overview

One SvelteKit 3 app on Cloudflare Workers, built as a hexagon: use cases in a
portable core, every framework, database and SDK call in adapters around it. The
rules live in [AGENTS.md](../../AGENTS.md); the reasons in
[decisions](../decisions/).

## Components

| Package           | Name               | Responsibility                                                                     |
| ----------------- | ------------------ | ---------------------------------------------------------------------------------- |
| `apps/web`        | `@template/web`    | SvelteKit app and Worker: routes, adapters, Drizzle repositories, composition root |
| `packages/core`   | `@template/core`   | Use cases per feature: domain, ports, validation, service                          |
| `packages/errors` | `@template/errors` | `AppError`, `parse`, HTTP mapping, structured `log`                                |
| `packages/ui`     | `@template/ui`     | Design tokens (`src/app.css`), primitives, `cn`, shared Vite and Kit options       |

Workspace imports go through package names (`@template/core/todos/service`);
inside `apps/web`, `#lib/*.js` resolves `src/lib/*`. No barrel files.

## Layout

```text
.
├── .agents/skills/            setup, add-feature, add-plan, upgrade-template
├── .github/                   ci.yml, backup.yml, preview-cleanup.yml, rulesets/main.json, repo-setup.sh
├── apps/web/
│   ├── drizzle/               generated migrations, committed
│   ├── e2e/  smoke/           Playwright: local end to end, post-deploy read-only checks
│   ├── messages/  project.inlang/   Paraglide catalogs
│   ├── scripts/               ensure-dev-vars.ts, restore-replay.ts
│   ├── src/
│   │   ├── content/blog/      Markdown posts
│   │   ├── lib/server/
│   │   │   ├── container.ts   Ctx (ports + auth + origin), createCtx, requireCtx
│   │   │   ├── ports.ts       buildPorts(bindings, defer): the composition root
│   │   │   ├── actor.ts       actorFromLocals
│   │   │   ├── http.ts        actorLoad, actorJson, activeOrganizationId
│   │   │   ├── form-action.ts formAction
│   │   │   ├── adapters/      auth, mailer + mail/, r2-storage, creem, rate-limit,
│   │   │   │                  analytics, turnstile, realtime-token, trace
│   │   │   ├── db/            client, schema, types, tenant (withTenant), repo (repositories()), repositories/<feature>.ts
│   │   │   ├── workflows/example.ts
│   │   │   └── sse.ts
│   │   ├── routes/            (marketing) prerendered, (auth), app/ behind the auth boundary, api/
│   │   ├── hooks.server.ts    trace, session to locals, Ctx, rate limit, security headers, handleError
│   │   └── worker.ts          Workers entry: SvelteKit fetch + scheduled
│   ├── tests/isolate-db.ts    truncate list, one entry per table
│   └── wrangler.jsonc  vite.config.ts  vitest.config.ts  drizzle.config.ts
├── packages/core/src/<feature>/{domain,ports,validation,service}.ts
├── packages/errors/src/{app-error,parse,http,log}.ts
├── packages/ui/src/{app.css,components/ui/,utils/cn.ts,kit/vite.ts}
├── scripts/                   root Bun tooling: invariants, secrets, svelte, i18n, catalog, upgrade-template
├── docs/  DESIGN.md  AGENTS.md
└── package.json  bunfig.toml  mise.toml  lefthook.yml  oxlint.config.ts  .dependency-cruiser.ts
```

## The shape of a feature

`packages/core/src/<feature>/` holds four fixed files:

| File            | Holds                                                         | May import                                        |
| --------------- | ------------------------------------------------------------- | ------------------------------------------------- |
| `domain.ts`     | Entities, constants, rules                                    | other `domain.ts`, `@template/errors/app-error`   |
| `ports.ts`      | Interfaces the use cases need: repositories, mailer, clock... | its `domain.ts`                                   |
| `validation.ts` | Zod schemas for use case input                                | its `domain.ts`, `zod`                            |
| `service.ts`    | Use cases `fn(ports, actor, input)`; authorization lives here | domain, ports, validation, other services, errors |

Core never imports Drizzle, better-auth, `cloudflare:*`, `@sveltejs/kit`,
`$app/*` or `#lib`. `bun run check:deps` (dependency-cruiser) fails the build if
it does. Features: accounts, analytics, billing, flags, mailers, maintenance,
newsletter, notes, notifications, organizations, realtime, storage, todos.
Domain files shared with the browser: `billing/domain.ts` (plan catalog),
`organizations/domain.ts` (permission statements, roles, `can`),
`flags/domain.ts`, `notifications/domain.ts`.

## Adapters and the composition root

Every outbound SDK and binding lives in `apps/web/src/lib/server/adapters/` or
`db/`. `ports.ts` builds each feature's ports from the Worker bindings
(`createCtx` in `container.ts` passes `env` from `cloudflare:workers`, never
`event.platform`): Drizzle repositories, the mailer, R2, Creem, the rate
limiter. `container.ts` adds better-auth and the request origin to make the
`Ctx`. Only `container.ts`, `ports.ts` and the adapter and db modules import
adapters; routes never do.

## Request flow

1. `hooks.server.ts` resolves the session into `locals.user` / `locals.session`,
   mounts better-auth on `/api/auth/*`, rate limits, sets security headers.
2. `routes/app/+layout.server.ts` redirects anonymous visitors to `/login`.
3. A route wraps its load in `actorLoad((ctx, { actor, event }) => ...)` and
   its actions in `formAction((ctx, { actor, form, event }) => ...)` (both use
   `requireCtx(locals)` and `actorFromLocals(locals)`), then calls one use
   case: `await addTodo(ctx.todos, actor, { organizationId, title })`.
4. The use case parses input (`parse(schema, input)`), authorizes (actor scoping,
   `requireMember` / `requirePermission` loaded through a port) and calls ports.
5. Failures are `AppError`. Actions convert with `failFrom(e)` (inside
   `formAction`), loads and `actorJson` endpoints with `httpError(e)`.

Routes hold no logic. A load never `fetch`es its own `+server.ts`.

## Errors and logging

`App.Error` is `{ message, code, id? }`. `AppError` codes (`unauthorized`,
`forbidden`, `not_found`, `conflict`, `invalid`, `rate_limited`,
`limit_reached` 402, `internal`) map to HTTP statuses in
`packages/errors/src/app-error.ts`. `parse` turns a Zod failure into `invalid`
with field errors. `handleError` logs the unexpected rest with an error id (the request's `cf-ray` trace) and
returns only `{ message: 'Internal error', code: 'internal', id }`. Runtime
code logs through `log.info|warn|error` from `@template/errors/log`, never
`console.*`. See [observability](observability.md).

## Worker entry and background work

The adapter emits only `fetch`, so `apps/web/src/worker.ts` re-exports it from
`#kit-worker` and adds `scheduled` (daily `0 3 * * *` maintenance purge); add a
`queue` handler there if you need one. Non-HTTP handlers build ports with
`buildPorts(env, defer)` and
call the same use cases. Durable workflows live in
`apps/web/src/lib/server/workflows/`; each step builds ports and calls a use
case, and must be idempotent. See [cloudflare.md](cloudflare.md).

## Topics

[multi-tenancy](multi-tenancy.md), [database](database.md), [auth](auth.md),
[billing](billing.md), [plans](plans.md), [realtime](realtime.md),
[streaming](streaming.md), [notifications](notifications.md),
[newsletter](newsletter.md), [flags](flags.md), [analytics](analytics.md),
[security](security.md), [backups](backups.md),
[cloudflare](cloudflare.md), [observability](observability.md).
