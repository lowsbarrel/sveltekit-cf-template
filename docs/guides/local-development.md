# Local development

Prerequisites: [mise](https://mise.jdx.dev) and Docker. No Node: Bun is pinned in
`mise.toml` and runs every tool, as `bunx --bun <cli>`. No Cloudflare account is
needed for dev or tests; Hyperdrive points at the compose database and
KV/R2/queues are emulated. Every command runs from the repo root.

```sh
mise install        # Bun 1.4.4
bun install         # one lockfile for all workspaces; installs lefthook hooks
bun run db:up       # Postgres 17 (compose.dev.yaml), database `app` on 5432, waits until healthy
bun run generate    # .dev.vars, worker types, Paraglide messages
bun run db:migrate  # apply apps/web/drizzle/
bun run dev         # http://localhost:5173
bun run test        # all Vitest projects
bun run db:down
```

`bun run dev` seeds `apps/web/.dev.vars` from `.dev.vars.example` on first run.
It is gitignored and never deployed. Set `EMAIL_DEBUG=true` there to get
verification and magic links in the console; the link is a bearer credential.

Check: `curl -s http://localhost:5173/api/health` returns ok.

## Commands

| Command                     | Does                                                       |
| --------------------------- | ---------------------------------------------------------- |
| `bun run dev`               | Vite dev server                                            |
| `bun run build`             | Production build                                           |
| `bun run test` / `test:e2e` | Vitest projects / Playwright on `wrangler dev`             |
| `bun run lint`              | `bun fmt --check`, oxlint, `check-svelte`                  |
| `bun run format`            | `bun fmt`                                                  |
| `bun run typecheck`         | `bun check` + every workspace's `typecheck` (svelte-check) |
| `bun run check:invariants`  | Greppable repo rules                                       |
| `bun run check:secrets`     | Blocks committed credentials                               |
| `bun run check:deps`        | sherif + dependency-cruiser layer rules                    |
| `bun run check:unused`      | knip                                                       |
| `bun run check:dupes`       | jscpd                                                      |
| `bun run db:generate`       | Drizzle migration from schema changes                      |
| `bun run db:migrate`        | Apply migrations (local unless `DATABASE_URL` is set)      |

Web-only scripts run with `bun run --filter @template/web <script>`: `preview`
(build + `wrangler dev`, port 8787), `cf-typegen`, `i18n:compile`, `db:studio`,
`test:smoke`.

## After you change X, run Y

| Changed                                | Run                                                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| `apps/web/src/lib/server/db/schema.ts` | `bun run db:generate`, `bun run db:migrate`, add the table to `apps/web/tests/isolate-db.ts` |
| `apps/web/wrangler.jsonc`              | `bun run generate` (regenerates `worker-configuration.d.ts`)                                 |
| `apps/web/messages/*.json`             | `bun run generate`                                                                           |

Never hand-edit `worker-configuration.d.ts`, `#lib/paraglide/` or migrations.

## Runtime parity

`bun run dev` serves SSR through Vite with Miniflare-backed bindings, not workerd.
The gap is covered by the `web` Vitest project (workerd),
`bun run --filter @template/web preview` and E2E. Cron locally: start `preview`,
then `curl 'http://localhost:8787/__scheduled?cron=0+3+*+*+*'`.

## Troubleshooting

- **Wrong schema, confusing 500s**: two projects from this template both bind 5432. Change the port in `compose.dev.yaml`, `apps/web/drizzle.config.ts` and
  `localConnectionString` in `apps/web/wrangler.jsonc`.
- **`bun run test` fails at once**: Docker running and `bun run db:up` done?
- **Component tests find no browser**: `bunx --bun playwright install chromium`.
