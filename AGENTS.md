# Code organization

Keep the codebase clean by giving each thing **one home** and reusing it - never
restating a fact that already lives somewhere. Read this before adding a file,
and search for an existing home (the [Catalog](#catalog) first) before creating
a new one. Architecture goes in `docs/architecture/`, task guides in
`docs/guides/`, ADRs in `docs/decisions/`, design rules in `DESIGN.md`, all
written in English.

## The shape

Hexagonal. Dependencies point inward only, and `.dependency-cruiser.ts`
enforces it (`bun run check:deps`).

- **Features** live in `packages/core/src/<feature>/`: a plural directory with
  fixed file names, pure tests beside them.
  - `domain.ts`: entities, constants and rules. Imports only other `domain.ts`
    files and `@template/errors/app-error`. Client code may import it (plans,
    permissions, flags, notification kinds).
  - `ports.ts`: interfaces the use cases need (repositories, mailer, provider
    clients, `defer`). Imports only `domain.ts`.
  - `validation.ts`: zod schemas. Validation is born in the use case, never
    derived from a table (ADR 0007). Imports only `domain.ts` and zod.
  - `service.ts`: the use cases, `fn(ports, actor, input: unknown)`. Authorizes,
    `parse`s the input, throws `AppError`. Imports only its own hexagon, other
    features' services/ports/domain, and `@template/errors/{app-error,parse,log}`.
- **Core is portable**: nothing under `packages/core` or the pure part of
  `packages/errors` reaches `cloudflare:*`, `$app/*`, `@sveltejs/kit`, Drizzle,
  `postgres`, better-auth, aws4fetch or Creem.
- **Workspace imports** go through package names (`@template/core/notes/service`)
  declared as `"workspace:*"` in the importer's `package.json`. An unresolvable
  import fails `check:deps`.
- **SvelteKit 3**: `src/lib` is `#lib/*.js` (subpath import in
  `apps/web/package.json`), never `$lib`; build-time flags from `$app/env`;
  bindings from `cloudflare:workers` (`env`, `waitUntil`), never
  `event.platform` (ADR 0003).
- **Adapters** implement ports, in `apps/web/src/lib/server/`: `db/` (Drizzle
  schema, `client.ts`, `tenant.ts`, `repositories/<feature>.ts` mapping rows to
  entities, `repo.ts`) and `adapters/` (better-auth, mailer + templates, Creem,
  R2, rate limit, Turnstile, PostHog, realtime tokens).
- **The app** is inbound adapters plus the composition root: `ports.ts`
  (`buildPorts(env, defer)` wires every repository and adapter into each
  feature's ports) and `container.ts` (`Ctx` = ports + `auth` + `origin`,
  set on `locals.ctx` by `hooks.server.ts`). A route calls one use case through
  a helper that resolves the `Ctx` and the `Actor` and converts errors, and holds
  no logic: actions use `formAction` (`form-action.ts`, `failFrom`), loads
  `actorLoad` and JSON endpoints `actorJson` (`http.ts`, `httpError`; `apiError`
  for public JSON APIs). Non-HTTP work (cron, workflows, webhooks)
  builds ports with `buildPorts(env)` and calls a use case. Unknown errors go
  through `handleError` (correlation id) exported by `hooks.server.ts`.

The recipe is [docs/guides/adding-features.md](docs/guides/adding-features.md);
the reasoning is [ADR 0001](docs/decisions/0001-hexagonal-core.md).

## One home per concept

| Concept                                             | Its one home                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Domain logic + authorization                        | `packages/core/src/<feature>/service.ts`                                                  |
| Input validation                                    | `packages/core/src/<feature>/validation.ts`                                               |
| `AppError`, codes → HTTP status, `parse`            | `packages/errors/src/{app-error,parse}.ts`                                                |
| `failFrom`, `httpError`, `apiError`, `handleError`  | `packages/errors/src/http.ts` (apps only)                                                 |
| Runtime logs                                        | `log` in `packages/errors/src/log.ts`                                                     |
| Permission vocabulary (statements, roles, `can`)    | `packages/core/src/organizations/domain.ts`; better-auth's access control derives from it |
| Plan tiers, limits, entitlement rules               | `packages/core/src/billing/domain.ts`; Creem product ids per plan in `adapters/creem.ts`  |
| Feature flag vocabulary and rollout                 | `packages/core/src/flags/domain.ts`                                                       |
| Composition root                                    | `apps/web/src/lib/server/ports.ts` + `container.ts`                                       |
| DB schema (source of types + migrations)            | `apps/web/src/lib/server/db/schema.ts`; migrations `apps/web/drizzle/`                    |
| Outbound clients (SDKs, HTTP, bindings, mail)       | One adapter per service behind a port in `apps/web/src/lib/server/adapters/`              |
| Email content                                       | `apps/web/src/lib/server/adapters/mail/templates/` with `email_*` Paraglide strings       |
| Everything visible, design tokens                   | `packages/ui` (`src/app.css`, `src/components/ui/`)                                       |
| Design rules: visual language, UX patterns, UI copy | `DESIGN.md`                                                                               |
| Public identity (name, URL, OG)                     | `apps/web/src/lib/site.ts`                                                                |
| User-facing copy                                    | Paraglide `apps/web/messages/en.json`                                                     |
| Bindings + non-secret config                        | `apps/web/wrangler.jsonc` (typed by `cf-typegen`, optional ones in `src/app.d.ts`)        |
| Copyable binding snippets (KV, R2, queues, ...)     | `docs/architecture/cloudflare.md`                                                         |
| Repository rules                                    | `scripts/rules.ts` (registry) + one module per rule                                       |

Derive instead of duplicating: plan feature bullets come from the plan's
limits, better-auth roles come from the domain grants, canonical URLs come from
`site.ts`. If you write the same value or rule in two places, collapse it to one.

## Catalog

Generated by `bun run catalog`; `check:invariants` fails when it is stale. Search it before writing a helper, schema or component, and extend what is listed instead of adding a sibling.

- `@template/errors/app-error`: AppErrorCode, AppError, FieldError
- `@template/errors/http`: handleError, httpError, failFrom, apiError
- `@template/errors/log`: LogFields, LogRecord, configureLog, logContext, log
- `@template/errors/parse`: parse
- `@template/core/accounts/domain`: AVATAR_MAX_BYTES, AVATAR_POLICY, isAllowedAvatar, ERASURES_PREFIX, avatarKey, erasureKey, erasedUserId, UserSession, UserPasskey
- `@template/core/accounts/ports`: AccountRepository, AccountPorts
- `@template/core/accounts/service`: uploadEnabled, avatarUploadTarget, confirmAvatarUpload, eraseUserData, replayErasures, emailForUser, completeOnboarding, hasPasswordCredential, listUserSessions, revokeSession, revokeOtherSessions, ownsEntitledOrg, listUserPasskeys, deletePasskey
- `@template/core/accounts/validation`: avatarUploadInput, revokeSessionInput, revokeOtherSessionsInput, passkeyInput
- `@template/core/analytics/domain`: AnalyticsEvent
- `@template/core/analytics/ports`: Analytics
- `@template/core/analytics/service`: captureIfConsented
- `@template/core/billing/domain`: PlanLimits, Plan, PlanId, FREE_PLAN, PLAN_LIST, planById, bestPlan, ProductCatalog, availablePlans, planForProductId, ENTITLED_STATUSES, isEntitled, BillingTransition, classifyBillingTransition, entitledPlans, ProviderSubscription, Subscription, Purchase, SubscriptionSnapshot, PurchaseSnapshot, BillingEvent, WebhookStatus, BillingNotice
- `@template/core/billing/ports`: BillingRepository, BillingProvider, BillingPorts
- `@template/core/billing/service`: planForOrg, requireWithinLimit, requireActiveSubscription, getCatalog, getBillingOverview, checkout, checkoutIfOffered, openBillingPortal, cancelSubscription, syncSubscription, handleWebhook, applyWebhookEvent
- `@template/core/billing/validation`: billingInput, checkoutInput, cancelInput
- `@template/core/flags/domain`: FlagKey, Flags, isEnabled, fnv1a, withinRollout, rolloutFlags
- `@template/core/flags/ports`: FlagProvider, FlagPorts
- `@template/core/flags/service`: resolveFlags
- `@template/core/mailers/domain`: LinkMail, ChangeEmailMail, WelcomeMail, InvitationMail, BillingMail
- `@template/core/mailers/ports`: Mailer
- `@template/core/maintenance/domain`: PurgeResult, PurgeCutoffs, purgeCutoffs
- `@template/core/maintenance/ports`: MaintenanceRepository, MaintenancePorts
- `@template/core/maintenance/service`: purgeExpired
- `@template/core/newsletter/domain`: CONFIRM_TTL_MS, NewsletterSubscriber, sha256Hex
- `@template/core/newsletter/ports`: NewsletterRepository, CaptchaVerifier, NewsletterPorts
- `@template/core/newsletter/service`: subscribe, confirm
- `@template/core/newsletter/validation`: subscribeInput, confirmInput
- `@template/core/notes/domain`: Note, NoteFields
- `@template/core/notes/ports`: NoteRepository, NotePorts
- `@template/core/notes/service`: listNotes, createNote, updateNote, deleteNote
- `@template/core/notes/validation`: noteInput, createNoteInput, updateNoteInput, deleteNoteInput
- `@template/core/notifications/domain`: INBOX_LIMIT, NotifBodyKey, Notification, Notif, NotifyInput, NewNotification, newNotification
- `@template/core/notifications/ports`: NotificationRepository, NotificationPorts
- `@template/core/notifications/service`: notify, notifyOrg, listNotifications, latestNotificationId, inbox, notificationsSince, unreadCount, markRead
- `@template/core/notifications/validation`: sinceInput, markReadInput
- `@template/core/organizations/domain`: Actor, STATEMENTS, PermissionRequest, ROLE_GRANTS, can, Organization, Member, UserOrganization, TeamMember, PendingInvitation, Invitation, isOpen
- `@template/core/organizations/ports`: OrganizationRepository, OrganizationPorts
- `@template/core/organizations/service`: requireMember, requirePermission, orgContext, listUserOrgs, setActiveOrganization, listTeam, getInvitationPreview, renameOrganization
- `@template/core/organizations/validation`: organizationInput, renameOrganizationInput, setActiveOrganizationInput, invitationInput
- `@template/core/realtime/domain`: TOKEN_TTL_S, RealtimeClaims, RealtimeGrant
- `@template/core/realtime/ports`: RealtimePorts
- `@template/core/realtime/service`: mintRealtimeToken
- `@template/core/realtime/validation`: mintTokenInput
- `@template/core/storage/domain`: UploadPolicy, ObjectMeta, assertSafeKey, assertUploadWithin
- `@template/core/storage/ports`: FileStore
- `@template/core/todos/domain`: Todo
- `@template/core/todos/ports`: TodoRepository, TodoPorts
- `@template/core/todos/service`: listTodos, addTodo, setTodoDone
- `@template/core/todos/validation`: todoTitle, addTodoInput, setTodoDoneInput
- `@template/ui/utils/cn.js`: cn
- `@template/ui/kit/vite.js`: templatePlugins, templateKitOptions
- `@template/ui/components/ui/`: Avatar, Button, Card, Checkbox, Dialog, DropdownMenu, GoogleLogo, Input, Label, Popover, Progress, Select, Table, Tabs, Textarea

## Stay clean

- **Reuse before you write.** Extend an existing use case or adapter; don't fork
  a parallel path. Use cases may call other use cases by receiving their ports
  (`addTodo` gets `billing` and calls `requireWithinLimit`).
- **One invariant runner.** `check:invariants` runs every rule registered in
  `scripts/rules.ts` and reports all violations at once
  (`bun scripts/check-invariants.ts <rule>` runs one); an allow-list entry or
  `check-svelte-ignore` that suppresses nothing fails it.
- **Delete, don't accumulate.** Remove dead code (`knip`) and duplicated code
  (`jscpd`). The `todos` feature and `apps/web/src/lib/vitest-examples` are
  references to delete, not foundations to copy.
- **No barrel files.** Packages list subpath `exports` that map to real files
  (`@template/core/notes/service`), never an `index.ts` that re-exports.
- **Write almost no comments.** The default is zero. A comment is allowed only
  for a load-bearing constraint the code cannot state itself, and then it is
  one line. No doc comments, no multi-line comments, at most 2 per file
  (`scripts/source-size.ts`). Config files (`.github/`, YAML, TOML, JSONC) carry
  none (`config-comments`). Explanation belongs in `docs/`.
- **Files stay under 400 lines of code**, tests included: blank lines and
  comments do not count (`scripts/source-size.ts`).
- **Repository hygiene** (`scripts/repo-rules.ts`): no em/en dashes, no
  `s-maxage` behind auth, JSON-LD escapes `<`, a load never fetches its own
  endpoint, `{@html}` only in its allow-list, `bun.lock` stays
  `lockfileVersion` 1, every table is in `tests/isolate-db.ts`, configs are
  TypeScript or JSON (never `.js`/`.cjs`/`.mjs`).
- **Match the surroundings** in naming and idiom.
- **Visible elements come from `packages/ui`.** Apps render no raw `button`,
  `label`, `select`, `textarea`, `dialog`, `table`, `progress`, `kbd`, `svg` or
  non-hidden `input`, no inline `style`, and import no UI library (`bits-ui`)
  directly; `scripts/check-svelte.ts` enforces it. A bespoke look becomes a
  variant of the primitive, never a raw element.
- **Write the efficient idiom.** `Set.has` for lookups, one pass instead of
  repeated scans, no useless spread, await, fallback or copy;
  `EFFICIENCY_RULES` in `oxlint.config.ts` enforces it.
- **`$effect` only syncs with an external system.** Timers, DOM APIs, streams
  and subscriptions; never to derive state or copy props into state. Use
  `$derived`, callbacks, `{#key}`, `{@attach}`, `onMount`.
- **Forms say whether they reset.** A `use:enhance` form passes
  `update({ reset: true })` (create) or `reset: false` (edit);
  `no-implicit-form-reset` in `scripts/check-svelte.ts` enforces it.
- **Brand color has one home:** the `primary-*` scale in
  `packages/ui/src/app.css`. Neutrals only from semantic tokens
  (`bg-background`, `text-foreground`, `bg-muted`, `border-border`, ...),
  status from `destructive`/`success`/`warning`. Never `gray-*`, `red-*`,
  `blue-*`, `text-primary-*` or `bg-white`: the `.dark` theme swaps only the
  tokens (`scripts/check-design.ts`). See `DESIGN.md`.
- **Route every outbound client through one adapter.** SDKs, `fetch` to third
  parties, Cloudflare bindings and mail live behind a port in
  `apps/web/src/lib/server/adapters/`; oxlint (`no-restricted-imports`,
  `no-restricted-globals`) and `check:deps` enforce it.
- **Observe through one logger.** Runtime logs go through
  `@template/errors/log` (structured JSON fields, snake_case event names),
  never raw `console.*`. Every line carries a `trace`: the request's `cf-ray`
  (`handleTrace` in `hooks.server.ts`), a fresh one per cron run (`worker.ts`),
  the instance id per workflow step, all through `withTrace`
  (`adapters/trace.ts`); `handleError` returns that trace as the error `id`.
  Workers Logs keeps only the app's own lines (invocation logs and traces off,
  query strings redacted in `wrangler.jsonc`), and `log` drops `ip`/`userAgent`
  fields. See `docs/architecture/observability.md`.

# Invariants

- The tenant is the organization. User-scoped resources scope by `actor.id`
  (owning the row is the permission - see `todos`); org-scoped resources scope
  by `organization_id` AND call `requirePermission(ports.organizations, ...)`
  for writes / `requireMember(...)` for reads (see `notes`).
  `activeOrganizationId` on the session is an untrusted hint - use cases
  re-verify membership from the database. Never trust a role sent by the client.
- App-layer `where organization_id = …` scoping is the primary isolation
  mechanism. A table may additionally opt into RLS as a backstop: a `pgPolicy`
  in `schema.ts` keyed on `current_setting('app.current_org_id', true)`
  (currently only `note`, also `FORCE`d by migration `0008`) and every query
  through `withTenant` (`db/tenant.ts`), which sets the context
  transaction-locally (never a session `SET`). Production connects as a
  non-superuser role; local dev runs as `postgres` (superuser), so RLS is inert
  there. Keep the app-layer `where` regardless (docs/architecture/multi-tenancy.md).
- Services signal failures by throwing `AppError`; anything else surfaces as a
  500 with code `internal` and a correlation id, never leaking internals.
- Never tell a caller whether an email address has an account. Magic-link and
  password-reset responses are unconditional by design.
- Auth endpoints are rate limited by better-auth (Postgres-backed,
  `rateLimit.customRules` in `adapters/auth.ts`); endpoints that email an
  address the caller chose have a custom rule. App endpoints use the
  `RATE_LIMITER` binding through the `rateLimit` port and
  `AppError('rate_limited', ...)`.
- Captcha (Turnstile) is opt-in: set **both** `TURNSTILE_SITE_KEY` (public var)
  and `TURNSTILE_SECRET_KEY` (secret), or neither (docs/architecture/auth.md).
  Breached-password rejection (`haveIBeenPwned`) is always on and fails closed.
- The email body carries magic-link and reset tokens - bearer credentials.
  Never log it. `EMAIL_DEBUG` does, and lives only in `.dev.vars`.
- Identity comes from `locals.user` (set in `hooks.server.ts`); protected pages
  go under `src/routes/app/`, whose layout redirects anonymous visitors. Auth
  screens live in `src/routes/(auth)/`.
- Public pages live in `src/routes/(marketing)/` and are prerendered: served
  from the ASSETS binding without invoking the Worker, so they never read the
  session. Adding a public page means adding it to `src/routes/sitemap.xml/+server.ts`.
- Metered quotas are enforced in the use case with `requireWithinLimit`, which
  throws `limit_reached` (402) - never gate a quota in a route or trust a plan
  sent by the client (docs/architecture/plans.md).
- Blog posts are trusted Markdown in `src/content/blog/*.md`, prerendered via
  `marked`; the post body is the sanctioned `{@html}`. Sanitize first if posts
  ever take untrusted input (docs/guides/blog.md).
- Every page renders `Seo.svelte`; anything behind the auth boundary passes
  `noindex`. The canonical origin comes from `site.ts`, never the request.
- Security headers are set twice on purpose: `hooks.server.ts` for Worker
  responses, `apps/web/_headers` for static assets. Change one, change the other.
- Never `fetch()` your own `+server.ts` from a `load`. Call the use case.
- Never `s-maxage` on an authenticated page.
- `Promise.all` on independent queries. Layout `load`s fetch everything in one
  parallel round and `untrack` the `url`. Crossing the auth boundary needs
  `goto(..., { refreshAll: true })`.
- `db` is always fresh (caching-disabled Hyperdrive); `dbCached` may be ~60s
  stale and is never invalidated by writes - only staleness-tolerant reads are
  wired to it in `ports.ts`. Auth and read-after-write always use `db`.
- Post-response work goes through the `defer` port (`waitUntil` in the
  composition root), never awaited inline.
- Workflow classes live in `apps/web/src/lib/server/workflows/` and are
  re-exported from `src/worker.ts`. Steps orchestrate only - build fresh ports
  per step, call a use case - and every step is idempotent.
- Durable Objects are allowed; a version that adds or changes a DO class ships
  via `deploy`, not `deploy:canary`, and cannot be rolled back across - keep DO
  migrations small or isolate them in a sidecar Worker (docs/architecture/realtime.md).
- No localStorage. A `load` returns only devalue-serializable data.
- Money and precise quantities use `decimalNumeric` (`db/types.ts`) -
  Postgres numeric ↔ decimal.js, never floats.
- File bytes move via presigned URLs (`FileStore` port, `adapters/r2-storage.ts`)
  with actor-scoped keys - never proxied through the Worker. Every actor-scoped
  R2 prefix is erased by `eraseUserData` (`packages/core/src/accounts/service.ts`)
  on account deletion; `restore:replay` re-applies erasure tombstones after a
  restore (docs/architecture/backups.md).
- Migrations in `apps/web/drizzle/` are generated, committed and never
  hand-edited, except an index on an already large table, which must be
  `IF NOT EXISTS` (docs/architecture/database.md). Migrations are
  expand/contract: production is trunk-based continuous deploy with flags and
  versioned rollback (ADR 0006).
- Secrets never in the repo: `.dev.vars` locally, `wrangler secret put` in
  production; `check:secrets` blocks committed credentials.

# Naming

- Branches: `<type>/<kebab-summary>`, e.g. `feat/note-sharing`.
- Commits and PR titles: Conventional Commits, `type(scope): summary`,
  lowercase, ≤72 chars. Types: feat, fix, docs, refactor, perf, test, build,
  ci, chore, revert.
- Files: kebab-case `.ts`; components PascalCase `.svelte`. Features are plural
  directories.
- Database: singular snake_case tables and columns; camelCase TS properties.
- Paraglide keys, `AppError` codes and log event names: snake_case.

# Git & PRs

- Commit and push only when asked. Work on a branch off `main` and land it
  through a pull request; merge is squash-only with the PR title as subject,
  after a green `ci` check (`.github/rulesets/main.json`, applied by
  `.github/repo-setup.sh`). Repo admins may bypass; that is the exception.
- Hooks come from `lefthook.yml`, installed by `bun install`. pre-commit takes
  seconds and looks at staged files: `bun fmt --staged`, oxlint and
  `scripts/check-svelte.ts` on them, plus `check:secrets` and the i18n, design
  and catalog checks. commit-msg enforces Conventional Commits. pre-push runs
  `typecheck`, then the vitest specs affected by the pushed changes
  (`vitest --changed` against the upstream branch), plus `check:invariants`,
  `check:deps`, `check:unused` and `check:dupes`; never e2e.
- CI (`.github/workflows/ci.yml`) is the authority: parallel jobs
  `conventions`, `static`, `typecheck`, `unit`, `web` (Postgres service),
  `build` (bundle-size guardrail), `e2e`, `audit` and `trivy`; the `ci` job
  gathers them and is a required check, with `semgrep` (`semgrep.yml`: registry
  packs plus the Bun rules in `.semgrep/`, an ERROR finding fails it). `preview`
  deploys each PR to a Worker Preview; `deploy` migrates and deploys `main`, then
  `smoke` tests the live URL (docs/guides/deploy.md).
- Never commit secrets or `.dev.vars*`; never force-push `main`; the lockfile is
  committed and CI installs `--frozen-lockfile`.

# Workflow

- `mise install` pins Bun (the only runtime; Node is never needed). `bun install`
  at the root installs every workspace and the hooks. `bun run db:up` starts
  Postgres (`compose.dev.yaml`, database `app` on 5432); `bun run generate`
  writes `.dev.vars`, the Worker types and the Paraglide runtime;
  `bun run dev` serves `apps/web` (docs/guides/local-development.md).
- CLIs from `node_modules` run with `bunx --bun` (vite, vitest, playwright,
  svelte-check, svelte-kit, wrangler, drizzle-kit, knip, jscpd, depcruise).
  `format` is `bun fmt` (config in `bunfig.toml`); `lint` is `bun fmt --check`,
  oxlint with tsgolint (`oxlint.config.ts`) and `scripts/check-svelte.ts`.
  `check:deps` runs sherif on the workspace manifests and dependency-cruiser on
  imports.
- TypeScript is strict everywhere (`tsconfig.base.json`). `typecheck` runs
  `bun check` at the root and svelte-check in `apps/web` and `packages/ui`. No
  script is named `check`: Bun runs a package's `check` script in place of its
  built-in.
- Configs are TypeScript (`*.config.ts`, `.dependency-cruiser.ts`) or JSON.
- After changing `apps/web/wrangler.jsonc`: `bun run generate`. After changing
  `db/schema.ts`: `bun run db:generate` + `bun run db:migrate`, and add every
  new table to `apps/web/tests/isolate-db.ts` (`check:invariants` enforces it).
  After changing `messages/en.json`: `bun run generate`.
- Paraglide is English-only with the plumbing kept, so another locale is config,
  not a refactor; `scripts/check-i18n.ts` rejects unused keys and hard-coded
  template text. Legal pages are the exception: another jurisdiction is a
  different document, not a translation.
- Tests: `bun run test` runs the vitest projects from the root `vitest.config.ts`:
  `node` (pure `packages/*` and `scripts` specs), `workers` (integration specs in
  `apps/web/src/lib/server/*.spec.ts`, inside workerd against real Postgres,
  building ports with `buildPorts(env)`; tables truncated before each test, so
  assert on counts) and `browser` (`*.svelte.spec.ts` in Chromium).
  `bun run test:e2e` covers HTTP behaviour (hooks, routing, auth) with Playwright.
  Fakes only for external services, by spreading a port.
- Guided workflows live in `.agents/skills/`: `setup`, `add-feature`,
  `add-plan`, `upgrade-template`. Read the matching `SKILL.md` first.
- Done means `bun run lint`, `typecheck`, `check:invariants`, `check:secrets`,
  `check:deps`, `check:unused`, `check:dupes`, `test` and `test:e2e` all pass.
