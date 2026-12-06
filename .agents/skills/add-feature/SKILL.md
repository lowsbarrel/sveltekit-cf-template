---
name: add-feature
description: Add a feature to this template end to end - database table, core use cases, repository, route adapter, UI, and tests - with authorization, rate limits, validation, and tests handled, and placed exactly where the hexagonal architecture expects. Clarifies real product decisions with the user before building. Includes the durable-execution (Cloudflare Workflows) + live-progress (SSE) variant. Use when asked to build/add a feature, a background job, a multi-step process, or a real-time UI.
---

# Add a feature

Run every command from the repo root. Paths below are repo-relative.

Build it so it's production-ready by default, following [AGENTS.md](../../../AGENTS.md):
**route (inbound adapter) → use case in `packages/core` → port → repository/adapter**.
Logic, authorization and validation live in the use case; failures are `AppError`s; UI
strings go through Paraglide; visible elements come from `@template/ui`. Search the
Catalog in AGENTS.md first and reuse existing use cases, ports and components.

## Clarify first - ask, don't guess

The user knows the product; you know the code. When the request leaves any of these open and
you can't infer it safely, **ask the user** (`AskUserQuestion`) rather than pick for them -
each one changes what you build:

- **Who is allowed to do this?** → actor-scoping (owning the row is the permission, like
  `todos`) vs an org role check via `requirePermission` (like `notes`). A new capability
  adds a statement in `packages/core/src/organizations/domain.ts`.
- **Is the data one user's, or shared by the whole organization?** → user-scoped vs
  org-scoped table (`organization_id`). See
  [docs/architecture/multi-tenancy.md](../../../docs/architecture/multi-tenancy.md).
- **Public or signed-in?** → prerendered `apps/web/src/routes/(marketing)/` (add it to the
  sitemap) vs behind the auth boundary in `apps/web/src/routes/app/`.
- **Does it cost money or consume a quota?** → a plan limit via `requireWithinLimit`
  (drive the **`add-plan`** skill for the limit itself).
- **Does it email a caller-chosen address, call a third party, or do slow/multi-step
  work?** → it needs a rate limit (`rateLimit` port), an adapter behind a port, and
  possibly a Workflow + SSE (below).
- **Is it destructive or irreversible?** → confirm in the UI; consider a soft delete.

State the assumptions you did make, so the user can correct them.

## Build it

Full worked walkthrough (real code from `todos`):
[docs/guides/adding-features.md](../../../docs/guides/adding-features.md). In short, for a
feature `<feature>` (plural):

1. **Table** - in `apps/web/src/lib/server/db/schema.ts` (singular snake_case, spread
   `timestamps`, owner or `organization_id` foreign key; money via `decimalNumeric`).
   `bun run db:generate` + `bun run db:migrate`, **and add the table to
   `apps/web/tests/isolate-db.ts`**.
2. **Core feature** - `packages/core/src/<feature>/`:
   - `domain.ts`: entity, constants, rules (no framework imports).
   - `ports.ts`: the repository interface and a `<Feature>Ports` bag (plus `billing`,
     `organizations`, `rateLimit`, `defer`... as needed).
   - `validation.ts`: zod schemas born here, never derived from the table.
   - `service.ts`: use cases `fn(ports, actor, input: unknown)` that `parse` the input,
     authorize (actor scoping, or `requireMember` / `requirePermission` from
     `../organizations/service`), call ports, throw `AppError`. Metered? `requireWithinLimit`.
   - `packages/core/package.json` exports `./*`, so `@template/core/<feature>/service`
     resolves with no edit (no barrel files).
3. **Repository + wiring** - implement the port with Drizzle in
   `apps/web/src/lib/server/db/repositories/<feature>.ts` (map rows to entities), register
   it in `repositories()` in `apps/web/src/lib/server/db/repo.ts`, then add the feature to
   `Ports` and `buildPorts` in `apps/web/src/lib/server/ports.ts`. Only staleness-tolerant
   reads use `dbCached`.
4. **Route** - thin `+page.server.ts` / `+server.ts` under `apps/web/src/routes/app/(main)/...`
   that calls one use case. Loads use `actorLoad`, JSON endpoints `actorJson`
   (both `#lib/server/http.js`, which also has `activeOrganizationId(locals)` for
   org-scoped loads); actions use `formAction` (`#lib/server/form-action.js`). Each
   hands you `(ctx, { actor, event })` (`formAction` adds `form`) and maps `AppError`
   to the response. See `apps/web/src/routes/app/(main)/+page.server.ts` (todos) and
   `apps/web/src/routes/app/(main)/notes/+page.server.ts` (org-scoped).
5. **UI** - `+page.svelte` with primitives from `@template/ui/components/ui/<Name>.svelte` and
   semantic tokens only ([DESIGN.md](../../../DESIGN.md)); plain `use:enhance` forms
   that say `update({ reset: true | false })` explicitly (no form library). Strings via `m.*()`: add keys to
   `apps/web/messages/en.json`, then `bun run generate`.
6. **Tests** - pure specs beside the core files (`packages/core/src/<feature>/*.spec.ts`,
   `node` project, fast-check over the schemas) and a `workers`-project
   integration spec `apps/web/src/lib/server/<feature>.spec.ts` that builds real ports with
   `buildPorts(env)` against Postgres (**including the authorization and cross-user / cross-org cases**).
   HTTP behaviour goes in `apps/web/e2e/`.
7. **Catalog** - `bun run catalog` to regenerate the Catalog in AGENTS.md.

## Production-readiness pass (before you call it done)

- [ ] Authorization is in the **use case**, not the route (actor/org scoping or `requirePermission`)
- [ ] Input is validated with a zod schema in `validation.ts`, `parse`d in the use case
- [ ] A **rate limit** guards any public or expensive endpoint (`rateLimit` port backed by
      the `RATE_LIMITER` binding → `AppError('rate_limited', ...)`); mail-to-a-stranger
      endpoints get a strict custom rule
- [ ] Metered resources call `requireWithinLimit` (`limit_reached` → 402)
- [ ] Failures are `AppError`s; the route converts with `actorLoad` / `actorJson` / `formAction`
- [ ] Outbound clients sit behind a port in `apps/web/src/lib/server/adapters/`
- [ ] User-facing text goes through Paraglide; UI comes from `@template/ui`
- [ ] The table is in `apps/web/tests/isolate-db.ts`; migrations are **generated**, not hand-edited
- [ ] The authorization tests exist and pass; `bun run catalog` is up to date
- [ ] `bun run lint && bun run typecheck && bun run check:invariants && bun run check:deps &&
bun run check:unused && bun run check:dupes && bun run test && bun run test:e2e` are green

When it's green, land it through a branch + PR (AGENTS.md "Git & PRs") so CI gates
it - don't commit to `main` unless the user asks.

## Long-running work (durable execution + live progress)

Slow, multi-step, retryable, or scheduled work - reports, uploads, slow APIs - is a
**Cloudflare Workflow** with progress streamed over **SSE** (short request, idempotent
retries, no Durable Objects). **Read [references/durable-execution-sse.md](references/durable-execution-sse.md)**
for the full blueprint (job table → core use cases → idempotent Workflow → DB-polling SSE
endpoint → `eventStream` UI) and adapt it. Key constraints: steps orchestrate only and are
idempotent (fresh `buildPorts(env)` each); the SSE endpoint reads through `db` (never
`dbCached`); add the `workflows` binding to `apps/web/wrangler.jsonc` + `bun run generate` +
re-export the class from `apps/web/src/worker.ts`; never `s-maxage` an authenticated SSE
route. For LLM token streaming, use the AI SDK's `toUIMessageStreamResponse()` instead
([docs/architecture/cloudflare.md](../../../docs/architecture/cloudflare.md#ai)).
