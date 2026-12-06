---
name: setup
description: All-in-one first-run setup for a SaaS built on this template. Interviews the user about their product (identity, auth, plans, capabilities), applies those choices to the codebase, tells them exactly which accounts to create and which paid plans (if any) they actually need, sets up the GitHub repo, and generates a personalized platform checklist. Use for onboarding, "set up / configure the project", "get started", or /setup.
---

# Set up the project

This is a Bun workspace: the app is `apps/web` (`@template/web`), features live in
`packages/core`, UI in `packages/ui`. Paths below are repo-relative and every command
(`bun run ...`) runs from the repo root.

Turn this template into the user's product AND get them ready to launch it. Assume the user
may not be a developer: use plain language, explain _why_ each step exists, and never make
them guess. Work in five phases - **orient → ask → apply → tell them what to sign up for →
generate the checklist** - and confirm before applying edits.

## Phase 0 - Orient

Get the project running first, so later edits can be checked: `mise install` (pins Bun),
`bun install` (all workspaces + lefthook hooks), `bun run db:up` (Postgres via Docker),
`bun run generate` (`.dev.vars`, Worker types, Paraglide), `bun run db:migrate`
([docs/guides/local-development.md](../../../docs/guides/local-development.md)).

Read `apps/web/src/lib/site.ts`, the root `package.json` (`name`),
`packages/core/src/billing/domain.ts` (`PLANS`) and `apps/web/wrangler.jsonc` so you show
current values as defaults and don't re-ask what's set. `"name": "sveltekit-cf-template"`
in `apps/web/wrangler.jsonc` means it's still a fresh template. Tell the user, briefly, what
you're about to do and that most of the accounts below have a free tier.

If the user is in Claude Code, recommend installing the Cloudflare skills plugin now
(`/plugin marketplace add cloudflare/skills`, then `/plugin install cloudflare@cloudflare`)
so you have first-party Workers/bindings guidance for the rest of setup - the MCP servers in
`.mcp.json` load automatically. When the user is charging money, also point them at Creem's
skills plugin and CLI. Both are in
[docs/guides/setup.md](../../../docs/guides/setup.md#5-agent-tooling).

## Phase 1 - Ask

Gather answers before touching anything. Use `AskUserQuestion` for the choices (batch up to
4); ask the free-text items (★) in chat. If the user is unsure, explain the trade-off and
recommend a default - don't stall.

- **Identity** - ★ product name · ★ one-line description (search engines show it) · ★
  production domain (or "not yet") · worker name (propose a kebab-case form; confirm)
- **Sign-in** (multi-select) - email + password · magic link · Google OAuth
- **Charging money?** - no (skip billing) · yes. If yes: tier shape (free only · free + one
  paid · free + two paid · custom) · trial (none · 7 · 14 days) · ★ per paid tier: name,
  monthly price, and which resources to limit
- **Extras** (multi-select) - transactional email · file uploads · background jobs · live
  progress (durable workflows) · AI · **product analytics (PostHog)** · **bot captcha
  (Cloudflare Turnstile)**
- **Database** - Neon (recommended) · Supabase · other Postgres

## Phase 2 - Apply to the codebase

Make the edits for the chosen answers (follow AGENTS.md "one home per concept" - edit the
one home, never duplicate), run `bun run generate` after touching `apps/web/wrangler.jsonc`
or `apps/web/messages/en.json`, and keep `bun run lint && bun run typecheck` green.
[docs/guides/setup.md](../../../docs/guides/setup.md#2-replace-the-template-identity) lists
every identity placeholder.

| Answer                                  | Edit                                                                                                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product / worker name                   | root `package.json` `name`; `apps/web/wrangler.jsonc` `name`; `apps/web/src/lib/site.ts` `name`; the consent cookie name in `apps/web/src/lib/consent.ts`; any `sveltekit-cf-template` left in blog content |
| Description / domain                    | `apps/web/src/lib/site.ts` `description` / `url`                                                                                                                                                           |
| Favicon                                 | prompt the user to replace `apps/web/src/lib/assets/favicon.svg` (template placeholder; SVG preferred, any square image works - the root layout imports it)                                                |
| Billing tiers, prices, limits, trials   | drive the **`add-plan`** skill (`packages/core/src/billing/domain.ts` + `apps/web/src/lib/plan-display.ts` + `apps/web/messages/en.json` + `creemProducts` in `apps/web/src/lib/server/adapters/creem.ts`) |
| Email / uploads / jobs / workflows / AI | add the matching snippet to `apps/web/wrangler.jsonc`, then `bun run generate` ([docs/architecture/cloudflare.md](../../../docs/architecture/cloudflare.md#binding-snippets))                              |
| Bot captcha (Turnstile)                 | set the `TURNSTILE_SITE_KEY` var in `apps/web/wrangler.jsonc`; the `TURNSTILE_SECRET_KEY` secret goes in the checklist ([auth](../../../docs/architecture/auth.md#hardening-captcha-and-breached-passwords)) |
| Analytics                               | set `PUBLIC_POSTHOG_KEY` in a `vars` block in `apps/web/wrangler.jsonc` (none ships; add one); it's already wired ([docs/architecture/analytics.md](../../../docs/architecture/analytics.md))                |

Also replace `@lowsbarrel` in `.github/CODEOWNERS` with the repo's GitHub owner or team
(derive it from `gh api user -q .login` / `gh repo view`, or ask). Feature flags ship ready
(`packages/core/src/flags/domain.ts`,
[docs/architecture/flags.md](../../../docs/architecture/flags.md)); tell the user to delete
the `example_flag` reference the same way they delete `todos`. Everything else - SHA
versioning, the update toast, rollback scripts - is always-on and needs no setup.

Do NOT create cloud resources or set secrets yourself - those go in the checklist for the
user to run. Do offer to run `sh .github/repo-setup.sh` for them (merge hygiene + branch
ruleset) once they've created the GitHub repo.

## Phase 3 - Tell them exactly what to sign up for

Based on their answers, tell the user in plain language which accounts to create, and - this
is the point - **whether they need to pay for anything**. Most start free:

| Account         | Needed for                         | Cost to start                                                                                                 |
| --------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GitHub          | the code repo + CI/CD              | Free                                                                                                          |
| Cloudflare      | hosting the app (Workers)          | Free - the **Workers Paid plan (~$5/mo)** is required only if they enabled **email** or **durable workflows** |
| Postgres (Neon) | the database                       | Free tier is plenty to launch                                                                                 |
| Creem           | taking payments (only if charging) | Free to open; takes a per-sale cut as Merchant of Record                                                      |
| Google Cloud    | "Sign in with Google" (only if on) | Free                                                                                                          |
| PostHog         | analytics (only if on)             | Generous free tier                                                                                            |
| A domain name   | a custom URL + sending email       | ~$10/yr from any registrar                                                                                    |

Call out the two real decisions: (1) a domain is needed for a custom URL and for
sending email from your own address; (2) Cloudflare's paid plan is only needed for email or
workflows - otherwise everything runs free.

## Phase 4 - Generate the checklist

Write a personalized **`SETUP-CHECKLIST.md`** at the repo root from
[references/checklist-template.md](references/checklist-template.md): the user's real values
substituted (worker name, domain, each paid tier → its Creem product and `CREEM_PRODUCT_*`
var), only the sections for what they enabled, and every account/secret/command spelled out.
Then summarize the top must-do steps and point them at
[docs/guides/setup.md](../../../docs/guides/setup.md) to run locally and
[docs/guides/deploy.md](../../../docs/guides/deploy.md) to go live.
