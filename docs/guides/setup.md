# Setup

From a fresh repo created from this template to a running app and a production
deploy. The `setup` skill (`/setup`) does the same interactively: it asks about
your product, applies the choices and writes a `SETUP-CHECKLIST.md`.

Read [AGENTS.md](../../AGENTS.md) (the rules) and
[architecture/overview.md](../architecture/overview.md) (the shape) first.

## 1. Run it locally

Follow [local-development.md](local-development.md): `mise install`,
`bun install`, `bun run db:up`, `bun run generate`, `bun run db:migrate`,
`bun run dev`.

## 2. Replace the template identity

CI fails until the template identity is replaced (step "Fail if template
placeholders were not replaced" in `.github/workflows/ci.yml`; the grep is
case-insensitive):

1. Replace `sveltekit-cf-template` everywhere:
   - root `package.json` `name`
   - `apps/web/wrangler.jsonc` `name` (the Worker name)
   - `apps/web/src/lib/site.ts`: `name`, `url`, `description` (SEO, sitemap, JSON-LD)
   - the consent cookie name in `apps/web/src/lib/consent.ts`, blog content
   - `apps/web/src/lib/assets/favicon.svg`: your favicon
2. Replace `__HYPERDRIVE_ID__` in `apps/web/wrangler.jsonc`
   ([deploy](deploy.md#first-time-provisioning-cli)).
3. For PR previews, replace `__PREVIEW_HYPERDRIVE_ID__` in its `previews` block with
   a Hyperdrive config for a preview database. CI does not check it; the preview
   job fails until it is set.
4. From the repo root: `sh .github/repo-setup.sh` (needs `gh` with admin). It
   applies squash-only merges and the `main` ruleset; templates copy files, not
   settings.

The `todos` feature demonstrates the architecture. Delete it with its tests when
you start your own.

## 3. Deploy

The first-time provisioning sequence (Postgres, Hyperdrive with
`--caching-disabled`, `BETTER_AUTH_SECRET`, GitHub secrets, first deploy) is one
block in [deploy.md](deploy.md#first-time-provisioning-cli). After that every
merge to `main` migrates and deploys. Once you have a domain, set it in
`apps/web/src/lib/site.ts` (`url`); canonical URLs and the sitemap come from there.

## 4. Opt-in features

Each is a seam: add the binding or var, create the resource, `bun run generate`.
Copyable snippets for every binding are in
[cloudflare.md](../architecture/cloudflare.md#binding-snippets).

| Feature             | Enable via                                                                                                | Doc                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Google OAuth        | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                                               | [auth](../architecture/auth.md)                                          |
| Captcha (Turnstile) | `TURNSTILE_SITE_KEY` var + `TURNSTILE_SECRET_KEY` secret, both or neither                                 | [auth](../architecture/auth.md#hardening-captcha-and-breached-passwords) |
| Transactional email | `send_email` binding + `EMAIL_FROM` var                                                                   | [auth](../architecture/auth.md#email)                                    |
| Billing (Creem)     | `CREEM_PRODUCT_*` vars + `CREEM_API_KEY` / `CREEM_WEBHOOK_SECRET` secrets + webhook `/api/webhooks/creem` | [billing](../architecture/billing.md)                                    |
| Object storage (R2) | `r2_buckets` + presigning keys                                                                            | [cloudflare](../architecture/cloudflare.md#kv-and-r2)                    |
| Key-value (KV)      | `kv_namespaces`                                                                                           | [cloudflare](../architecture/cloudflare.md#kv-and-r2)                    |
| Queues              | `queues` + a `queue` handler in `apps/web/src/worker.ts`                                                  | [cloudflare](../architecture/cloudflare.md)                              |
| Durable workflows   | `workflows` (`apps/web/src/lib/server/workflows/`)                                                        | [cloudflare](../architecture/cloudflare.md)                              |
| AI                  | `ai` binding + a streaming endpoint                                                                       | [cloudflare](../architecture/cloudflare.md#ai)                           |
| Cached reads        | second Hyperdrive binding `HYPERDRIVE_CACHED` (about 60s stale, never for auth)                           | [database](../architecture/database.md)                                  |
| Analytics (PostHog) | `PUBLIC_POSTHOG_KEY` / `PUBLIC_POSTHOG_HOST`                                                              | [analytics](../architecture/analytics.md)                                |

Plans and limits and the Markdown blog ship enabled: the free tier works out of the
box ([plans](../architecture/plans.md)), sample posts render ([blog](blog.md)).

## 5. Agent tooling

`.mcp.json` registers Cloudflare (docs, bindings, observability), Svelte, Context7 and Mobbin MCP servers. For Claude
Code, Cloudflare's skills plugin adds first-party Workers guidance:

- `/plugin marketplace add cloudflare/skills`
- `/plugin install cloudflare@cloudflare`

For billing, Creem's plugin (`/plugin marketplace add armitage-labs/creem-skills`,
`/plugin install creem-api@creem-skills`). Creem's CLI `login` rejects
`creem_test_*` keys; use the API in test mode, as the app does.

## Troubleshooting

- **CI fails on "template placeholders"**: `sveltekit-cf-template` or
  `__HYPERDRIVE_ID__` is still somewhere (section 2).
- **Hyperdrive cannot reach the database**: Hyperdrive only connects to origins
  that speak TLS. Self-hosted Postgres (including via Cloudflare Tunnel) needs
  server certificates.
- **Magic link never arrives locally**: no mail binding in dev; set
  `EMAIL_DEBUG=true` in `apps/web/.dev.vars`.
- More in [local-development.md](local-development.md#troubleshooting).
