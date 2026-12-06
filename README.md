<img width="2400" height="1350" alt="The template's pricing page in dark mode, shown in a tilted browser window" src="media/hero.jpg" />

<br />
<p align="center">
    <h1>sveltekit-cf-template</h1>
    <b>A production-ready SaaS template for SvelteKit on Cloudflare Workers. Auth, organizations, billing, email and tests are already done right; an AI coding agent builds the rest in the right place.</b>
    <br />
    <br />
</p>

English | [Italiano](README-IT.md)

sveltekit-cf-template is the part of a SaaS that is hard to get right and tedious to rebuild: a real auth boundary, organizations with role-based permissions, Merchant-of-Record billing with idempotent webhooks, layered rate limiting, transactional email, consent-gated analytics, tests that run in the real Workers runtime, and CI with gated deploys.

It is also a setup an AI coding agent can drive. The code is hexagonal (use cases in `packages/core`, adapters in `apps/web`) with the boundaries enforced by dependency-cruiser, [AGENTS.md](AGENTS.md) states the invariants, `docs/` explains every subsystem and records each decision, and the skills in `.agents/skills/` walk the agent through setup, new features and pricing changes, asking you whenever a decision is genuinely yours to make.

Start a new project with [**Use this template**](https://github.com/lowsbarrel/sveltekit-cf-template/generate) on GitHub.

Table of Contents:

- [Features](#features)
- [Getting Started](#getting-started)
  - [Make it yours](#make-it-yours)
  - [Build with an AI agent](#build-with-an-ai-agent)
  - [Commands](#commands)
  - [Deploy](#deploy)
- [Architecture](#architecture)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

## Features

- **Accounts** - Email and password, magic links, Google OAuth, two-factor (TOTP) and passkeys, email verification, breached-password rejection, and a settings area for profile, avatar, sessions and account deletion.

- **Organizations** - Teams with roles and typed permissions enforced in services, invitations with a public accept flow, an org switcher and first-run onboarding.

- **Multi-tenancy** - Every org-scoped query is isolated in the service layer, with an optional Postgres row-level-security backstop.

- **Billing** - Creem as Merchant of Record, so it remits VAT and sales tax for you. Free and paid tiers, trials, one-time lifetime purchases, per-plan quotas and HMAC-verified, idempotent webhooks.

- **Notifications** - Real-time in-app notifications over SSE: a persistent inbox, toasts and refresh signals.

- **Email** - Cloudflare Email Service with translatable templates for every auth flow, a double opt-in newsletter, and a fallback that logs instead of sending until you configure it.

- **Marketing and content** - Prerendered landing, pricing and legal pages and a Markdown blog, served as static assets with canonical URLs, Open Graph, JSON-LD and a sitemap.

- **Analytics** - PostHog, loaded only after the visitor accepts the consent banner, plus first-party server-side events.

- **Background work** - Cron, queues and durable Workflows as ready seams, with a live-progress SSE pattern.

- **Release safety** - Per-PR Worker Previews, feature flags with gradual rollout, versioned rollback, nightly encrypted off-provider backups, and account erasure that survives a restore.

- **Tests and CI** - Use-case tests inside the Workers runtime against real Postgres, pure domain tests, component tests in Chromium, Playwright end-to-end tests, git hooks through lefthook, and a post-deploy smoke test.

- **Guard rails** - oxlint with type-aware rules, dependency-cruiser for the hexagon's boundaries, knip for dead code, jscpd for duplicates, sherif for the workspace manifests, and one invariant runner for the repository's own rules.

## Getting Started

You need [mise](https://mise.jdx.dev) (it installs the pinned Bun; Node is never needed) and Docker for the local database. A Cloudflare account is needed only to deploy.

```bash
git clone https://github.com/lowsbarrel/sveltekit-cf-template.git my-app
cd my-app
mise install
bun install
bun run db:up
bun run db:migrate
bun run dev
```

The app runs at `http://localhost:5173`. The first `bun run dev` creates `.dev.vars` from `.dev.vars.example`, which sets `EMAIL_DEBUG=true` so magic links and verification emails are printed to the log instead of sent.

It is a Bun workspace: the SvelteKit app lives in `apps/web`, the use cases in `packages/core`, and every command runs from the repository root.

### Make it yours

Two placeholders must be replaced before CI passes on your copy:

1. **`sveltekit-cf-template`**, the identity token, anywhere in `package.json`, `apps/web/wrangler.jsonc` and `apps/web/src/` (the site name in `site.ts`, the consent cookie, the sample blog posts). CI searches for it case-insensitively.
2. **`__HYPERDRIVE_ID__`** in `apps/web/wrangler.jsonc`, once you create your Hyperdrive config.

CI fails while any `__..._ID__` placeholder is left in `package.json`, `apps/web/wrangler.jsonc` or `apps/web/src/`, so that includes the `previews` block's **`__PREVIEW_HYPERDRIVE_ID__`** (point it at a preview Hyperdrive config) and the commented `HYPERDRIVE_CACHED` / `KV` ids: fill or delete them too.

The `todos` feature is a worked example of the architecture (schema, repository, actor-scoped use case, protected page). Copy its shape, then delete it. [docs/guides/setup.md](docs/guides/setup.md) covers the rest.

### Build with an AI agent

The skills live in `.agents/skills/` and follow the Agent Skills format. In agents that support slash commands, type `/` and the name:

| Skill              | What it does                                                                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setup`            | Interviews you about the product, applies your answers to the codebase, and writes a personal checklist of the accounts to create, the paid plans you actually need (most start free) and the commands to run                           |
| `add-feature`      | Builds a feature end to end: database model, service with authorization, rate limits, validation, UI, translated strings and tests, placed where the architecture expects. It asks you about real product decisions instead of guessing |
| `add-plan`         | Adds or changes pricing tiers, limits, trials and entitlement rules; the pricing page and in-app upgrades follow                                                                                                                        |
| `upgrade-template` | Pulls later template improvements into your project and resolves the conflicts by the rules in [docs/guides/upgrading.md](docs/guides/upgrading.md)                                                                                     |

Git hooks from `lefthook.yml` keep it honest: pre-commit formats and lints the staged files in seconds, commit-msg enforces Conventional Commits, and pre-push runs `typecheck`, the affected tests and the invariant, dependency, dead-code and duplicate checks, so whatever the agent adds stays consistent with everything already here.

### Commands

Run these from the repository root.

| Command                                               | Action                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------ |
| `bun run dev`                                         | Vite dev server with hot reload                                          |
| `bun run test`                                        | Generate, migrate, then run the node, workerd and Chromium test projects |
| `bun run test:e2e`                                    | Playwright against `wrangler dev`                                        |
| `bun run typecheck`                                   | `bun check` plus `svelte-check` in each Svelte package                   |
| `bun run lint` / `bun run format`                     | `bun fmt`, oxlint and the Svelte template rules                          |
| `bun run check:invariants`                            | The repository rules in `scripts/rules.ts`                               |
| `bun run check:deps` / `check:unused` / `check:dupes` | dependency-cruiser and sherif, knip, jscpd                               |
| `bun run db:generate`                                 | Create a migration from schema changes                                   |
| `bun run db:migrate`                                  | Apply migrations (local, or `DATABASE_URL`)                              |
| `bun run deploy:rollback`                             | Roll production back to the previous version                             |

### Deploy

Merging to `main` deploys: CI migrates the production database, deploys the Worker and smoke-tests the live URL. Pull requests get their own preview URL. The first-time provisioning of Postgres, Hyperdrive, secrets and repository policy is one copy-paste CLI block in [docs/guides/deploy.md](docs/guides/deploy.md).

## Architecture

```mermaid
flowchart LR
  Browser --> Assets["Static assets<br/>marketing, blog"]
  Browser --> Hooks["hooks.server.ts<br/>session → locals.ctx, locals.user"]
  Hooks --> Route["Route adapter<br/>Ctx + Actor"]
  Jobs["src/worker.ts<br/>cron, workflows, webhooks"] --> UseCase
  Route --> UseCase["packages/core<br/>use case + authorization"]
  UseCase --> Ports{{"ports"}}
  Ports --> Repos["db/repositories"] --> DB[("Postgres<br/>via Hyperdrive")]
  Ports --> Adapters["adapters"]
  Adapters --> Creem["Creem"]
  Adapters --> Email["Email Service"]
  Adapters --> R2["R2<br/>presigned uploads"]
```

Identity flows one way: `hooks.server.ts` resolves the session into `locals.user` and builds the request `Ctx`, the route turns the user into an `Actor`, and the use case scopes every query by it. Routes are thin adapters; logic and authorization live in `packages/core/src/<feature>/service.ts`, which only sees ports, so a route cannot forget a permission check and the core never touches Cloudflare, Drizzle or an SDK. Public pages are prerendered and served from static assets without invoking the Worker.

```
.
├── apps/web/        SvelteKit app: routes, composition root, adapters, Drizzle schema, migrations
├── packages/core/   use cases per feature: domain, ports, validation, service
├── packages/errors/ AppError, parse, HTTP mapping, structured log
├── packages/ui/     design tokens and component primitives
├── scripts/         invariant runner, secret scan, Svelte template rules, catalog
├── docs/            architecture, guides and decisions (ADRs)
├── .agents/skills/  setup, add-feature, add-plan, upgrade-template
├── .github/         CI, previews, backups, branch ruleset
├── DESIGN.md        design rules
└── AGENTS.md        the invariants every change follows
```

| Layer     | Choice                                                                           |
| --------- | -------------------------------------------------------------------------------- |
| Framework | SvelteKit 3 (Svelte 5 runes) on Workers via `@sveltejs/adapter-cloudflare`       |
| Database  | Postgres through Hyperdrive: Neon, Supabase, RDS, self-hosted                    |
| ORM       | Drizzle (`postgres.js`, `drizzle-kit` migrations) behind repository ports        |
| Auth      | better-auth with the `organization` plugin                                       |
| Billing   | Creem (Merchant of Record)                                                       |
| i18n      | Paraglide JS 2, English only and wired for more                                  |
| Forms     | Progressive `use:enhance` + zod v4 in the use case                               |
| Styling   | Tailwind CSS v4 + `@lucide/svelte`                                               |
| AI        | Vercel AI SDK + `workers-ai-provider` (opt-in)                                   |
| Tests     | Vitest (node + workerd + Chromium), fast-check, Playwright                       |
| Tooling   | Bun (mise), `bun fmt`, oxlint, dependency-cruiser, knip, jscpd, sherif, lefthook |

## Documentation

Every page is written for both you and the agent, and checked against the code.

| Doc                                                                                                                                                                                           | What's inside                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [guides/local-development.md](docs/guides/local-development.md) · [guides/setup.md](docs/guides/setup.md)                                                                                     | Zero to running app to deployed                            |
| [architecture/overview.md](docs/architecture/overview.md)                                                                                                                                     | The hexagon, the composition root, errors, scripts         |
| [guides/adding-features.md](docs/guides/adding-features.md)                                                                                                                                   | The recipe: schema, repository, use case, route, UI, tests |
| [architecture/database.md](docs/architecture/database.md)                                                                                                                                     | Hyperdrive caching, migrations, Neon, money types          |
| [architecture/auth.md](docs/architecture/auth.md)                                                                                                                                             | Sign-in methods, organizations and permissions, email      |
| [guides/accounts.md](docs/guides/accounts.md)                                                                                                                                                 | Settings, avatars, invites, onboarding, deletion           |
| [architecture/multi-tenancy.md](docs/architecture/multi-tenancy.md)                                                                                                                           | Org as tenant, app-layer isolation, RLS                    |
| [architecture/billing.md](docs/architecture/billing.md) · [architecture/plans.md](docs/architecture/plans.md)                                                                                 | Creem, webhooks, tiers, trials, quotas                     |
| [architecture/notifications.md](docs/architecture/notifications.md) · [architecture/streaming.md](docs/architecture/streaming.md) · [architecture/realtime.md](docs/architecture/realtime.md) | SSE, reconnects, the WebSocket sidecar                     |
| [architecture/cloudflare.md](docs/architecture/cloudflare.md) · [architecture/observability.md](docs/architecture/observability.md)                                                           | KV, R2, cron, queues, workflows, AI, logs                  |
| [guides/blog.md](docs/guides/blog.md) · [architecture/newsletter.md](docs/architecture/newsletter.md) · [architecture/analytics.md](docs/architecture/analytics.md)                           | Content, double opt-in, consent-gated PostHog              |
| [guides/i18n.md](docs/guides/i18n.md) · [DESIGN.md](DESIGN.md)                                                                                                                                | Paraglide, the component kit, styling rules                |
| [guides/testing.md](docs/guides/testing.md)                                                                                                                                                   | The test layers, hooks and CI                              |
| [architecture/security.md](docs/architecture/security.md) · [guides/ai-compliance.md](docs/guides/ai-compliance.md)                                                                           | Every defense, and AI transparency duties                  |
| [guides/deploy.md](docs/guides/deploy.md) · [architecture/flags.md](docs/architecture/flags.md) · [architecture/backups.md](docs/architecture/backups.md)                                     | Provisioning, CI, flags, rollback, backups                 |
| [guides/upgrading.md](docs/guides/upgrading.md)                                                                                                                                               | Pulling later template improvements into your project      |
| [decisions/](docs/decisions/)                                                                                                                                                                 | Why the template is built this way, one ADR per decision   |

## Contributing

Contributions are welcome. Work on a branch off `main` and open a pull request: CI checks Conventional Commit titles, then runs the invariant and secret checks, lint, types, dependency boundaries, dead code and duplicates, tests, a build with a bundle-size guardrail, end-to-end tests and a dependency audit. [AGENTS.md](AGENTS.md) describes how the code is organised and what "done" means.

## Security

- Authorization lives in use cases, never routes, and organization roles are always loaded from the database rather than trusted from the client.
- Auth endpoints are rate limited, no form reveals whether an email has an account, and passwords found in known breaches are rejected.
- Unexpected errors return only a correlation id, and security headers cover both Worker responses and static assets.
- Secrets live in `.dev.vars` locally and in `wrangler secret put` in production; `check:secrets` blocks committed credentials, and new npm releases wait a week before Bun installs them.

Please report vulnerabilities privately through a [GitHub security advisory](https://github.com/lowsbarrel/sveltekit-cf-template/security/advisories/new) rather than a public issue.

## License

This repository is available under the [MIT License](LICENSE).
