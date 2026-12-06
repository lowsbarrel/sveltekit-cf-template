# Testing

`bun run test` runs every Vitest project from the repo root; `bun run test:e2e`
runs Playwright. Done means `bun run lint`, `bun run typecheck`,
`bun run check:invariants`, `bun run check:deps`, `bun run check:secrets` and
`bun run test` pass.

## Vitest projects

The root `vitest.config.ts` lists three projects:

| Project | Config                              | Runs                                                                    |
| ------- | ----------------------------------- | ----------------------------------------------------------------------- |
| workers | `apps/web/vitest.config.ts`         | `apps/web/src/**/*.spec.ts` inside workerd, against real Postgres       |
| browser | `apps/web/vitest.browser.config.ts` | `apps/web/src/**/*.svelte.spec.ts` component specs in headless Chromium |
| node    | inline in `vitest.config.ts`        | `packages/*/src/**/*.spec.ts` and `scripts/**/*.spec.ts`, plain Bun     |

- **node**: pure domain and validation specs (fast-check over the schemas). No
  database, no Workers runtime.
- **workers**: integration specs next to the composition root
  (`apps/web/src/lib/server/<feature>.spec.ts`) call core use cases through
  `buildPorts(env)`; this is where authorization is proven. The pool reads
  `wrangler.jsonc`, so Hyperdrive points at the compose database and `.dev.vars`
  is loaded. Tables are truncated before each test (`apps/web/tests/isolate-db.ts`)
  and files run serially.
- **browser**: `bunx --bun playwright install chromium` once.

Run one project: `bunx --bun vitest run --project node`.

## E2E and smoke

- `apps/web/e2e/`: Playwright drives the production build on `wrangler dev`
  (signup, todo, signout, health, headers). The config seeds `.dev.vars`,
  migrates, builds and boots the server.
- `apps/web/smoke/`: read-only checks against the live URL (`TEST_PAGE_URL`):
  `/api/health`, home, `/pricing`, `/login`. No mutations. Runs after `deploy`
  on `main`, outside the merge gate.

## Rules

- Every new table goes into `apps/web/tests/isolate-db.ts`.
- Property tests use [fast-check](https://fast-check.dev/) over validation schemas.
- HTTP behaviour (redirects, headers, cookies) belongs in E2E.
- Auth flows that send email need `EMAIL_DEBUG=true` in `.dev.vars` (the default
  from `.dev.vars.example`).
- Keep specs hermetic to `wrangler.jsonc`: force an optional binding off in the
  spec, e.g. `createAuth({ ...env, EMAIL: undefined, EMAIL_DEBUG: 'true' }, ...)`.

## A workerd integration spec

```ts
import { env } from 'cloudflare:workers';
import type { Actor } from '@template/core/organizations/domain';
import { addTodo, listTodos } from '@template/core/todos/service';
import { beforeEach, describe, expect, it } from 'vitest';
import { user } from './db/schema';
import { buildPorts } from './ports';

const { db, ports } = buildPorts(env);
const organizationId = 'org-todos';
let actor: Actor;
let other: Actor;

beforeEach(async () => {
	actor = { id: crypto.randomUUID() };
	other = { id: crypto.randomUUID() };
	await db.insert(user).values([
		{ id: actor.id, name: 'Ada', email: 'ada@example.com' },
		{ id: other.id, name: 'Grace', email: 'grace@example.com' }
	]);
});

describe('todos service', () => {
	it('scopes todos to their owner', async () => {
		await addTodo(ports.todos, actor, { organizationId, title: 'Mine' });
		expect(await listTodos(ports.todos, other)).toHaveLength(0);
	});
});
```

## Git hooks (lefthook)

`bun install` runs `lefthook install`.

- **pre-commit**: `bun fmt --staged`, oxlint on staged files, `check-svelte` on
  staged `.svelte`, `check:secrets`, and the `i18n`, `design` and `catalog`
  invariant rules.
- **commit-msg**: Conventional Commits, subject at most 72 characters.
- **pre-push**: `typecheck` then `vitest --changed`, `check:invariants`,
  `check:deps`, `check:unused`, `check:dupes`.

## CI

`.github/workflows/ci.yml` runs the same commands as separate jobs (`static`,
`typecheck`, `unit` for `node` + `browser`, `web` for `workers` with a Postgres
service container, `build` with the bundle-size guardrail, `e2e`). Core's independence from
Cloudflare is enforced by `check:deps`. Full pipeline in [deploy.md](deploy.md#ci-pipeline).
