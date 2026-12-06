# Cloudflare platform

Every binding beyond the database, how non-request work runs, and copyable
snippets for each opt-in binding. `apps/web/wrangler.jsonc` carries no comments;
the options live here. After any binding change run `bun run generate` so `env`
stays typed.

Bindings are read from `import { env, waitUntil } from 'cloudflare:workers'`,
only in the composition root, adapters and `hooks.server.ts` (the
`RATE_LIMITER` check). Core reaches them through ports.

## What ships enabled

Two configs: the SvelteKit adapter rewrites whatever `main` points at, so the
build reads `apps/web/wrangler.adapter.jsonc` (where the Kit worker is written),
while dev, deploy and type generation read `apps/web/wrangler.jsonc`, whose
`main` is the custom entry `src/worker.ts`.

`HYPERDRIVE` (Postgres, caching disabled), `ASSETS`, the daily cron
`0 3 * * *`, the `RATE_LIMITER` binding (100 per 60s per IP), `observability`
and `upload_source_maps`, and a `previews` block with its own `HYPERDRIVE`.

## KV and R2

KV is small, hot, eventually consistent key-value state; R2 is S3-compatible
object storage with zero egress. Both are emulated locally. Create the resource
(`bunx --bun wrangler kv namespace create KV`, `bunx --bun wrangler r2 bucket create <name>`),
add the snippet, `bun run generate`, then expose it through a port.

**Presigned uploads and downloads.** `packages/core/src/storage/` defines the
storage port and policy; `apps/web/src/lib/server/adapters/r2-storage.ts` signs
URLs with `aws4fetch` against R2's S3 API (the binding cannot presign), so the
browser PUTs and GETs straight to R2. Needs `R2_ACCESS_KEY_ID` /
`R2_SECRET_ACCESS_KEY` secrets and `R2_ACCOUNT_ID` / `R2_BUCKET` vars. Keys are
actor-scoped by the calling use case (`${actor.id}/...`), which is the
authorization.

**Size and type.** The caller passes a policy. `assertUploadWithin({ contentType, size }, { allowedTypes, maxBytes })`
throws `invalid` before a URL is issued, and `presignUpload(key, { contentType, contentLength })`
signs both the content type and the exact byte length into the URL, so R2 rejects a
mismatched `Content-Type` or a body of a different length at the edge
(`403/SignatureDoesNotMatch`). Browsers compute `Content-Length` from the body and
cannot override it, so signing the declared size pins the upload to the validated
length. The authoritative gate is still a signed `HEAD` after upload, re-checked
against the same policy, deleting the object on a violation. The avatar flow is
the reference ([accounts](../guides/accounts.md#avatars)).
A per-plan cap lives in `packages/core/src/billing/domain.ts`, a fixed one like
the avatar's in `packages/core/src/accounts/domain.ts`.

## Async work and schedules

- **Post-response work**: `waitUntil` from `cloudflare:workers`, wrapped in a port;
  never awaited inline.
- **Cron**: `triggers.crons` drives `scheduled` in `apps/web/src/worker.ts`, which
  calls the maintenance use case (purge expired sessions and verifications,
  notifications older than 90 days, webhook events older than 30 days).
  Locally: `bun run --filter @template/web preview`, then
  `curl 'http://localhost:8787/__scheduled?cron=0+3+*+*+*'`.
- **Queues**: add the `queues` snippet and a `queue` handler next to `scheduled`:

  ```ts
  async queue(batch, env) {
  	const composition = buildPorts(env);
  	try {
  		for (const message of batch.messages) {
  			await handleJob(composition.ports.jobs, message.body);
  			message.ack();
  		}
  	} finally {
  		await composition.close();
  	}
  }
  ```

- **Workflows**: [Cloudflare Workflows](https://developers.cloudflare.com/workflows/)
  give checkpointed steps, retries and sleeps up to weeks. The example in
  `apps/web/src/lib/server/workflows/example.ts` (load user, sleep a day,
  idempotent maintenance) is exported from `apps/web/src/worker.ts`; add the
  `workflows` snippet, then `env.EXAMPLE_WORKFLOW.create({ params })`. Each step
  builds ports, closes them in a `finally`, and calls a use case (the `worker.ts`
  pattern); a step may run more than once, so it must be idempotent. On a schedule, start
  it from `scheduled` with a deterministic id
  (`` `nightly-${new Date(controller.scheduledTime).toISOString().slice(0, 10)}` ``)
  so cron retries cannot double-start. Worker Previews support Workflows.
- **Streaming**: a SvelteKit endpoint can return a streaming `Response`; see
  [streaming.md](streaming.md).
- **WebSockets**: stateful rooms need Durable Objects, kept in a sidecar Worker so
  this app stays on the canary and rollback model ([realtime.md](realtime.md)).

## AI

`ai` and `workers-ai-provider` are installed but no endpoint ships: Workers AI
needs Cloudflare auth even locally. Add the `ai` snippet, `bun run generate`,
put the model call behind an adapter and a port, and stream from the route:

```ts
import { convertToModelMessages, streamText, type UIMessage } from 'ai';
import { createWorkersAI } from 'workers-ai-provider';

export function chat(ai: Ai, messages: UIMessage[]) {
	const workersai = createWorkersAI({ binding: ai });
	return streamText({
		model: workersai('@cf/meta/llama-3.3-70b-instruct-fp8-fast'),
		messages: convertToModelMessages(messages)
	}).toUIMessageStreamResponse();
}
```

Read [ai-compliance.md](../guides/ai-compliance.md) before shipping AI.

## A second Worker

For a Durable Object without losing canary and rollback on this app:

- `apps/<name>/` with its own `wrangler.jsonc` and `package.json` in the workspace;
  reuse the Hyperdrive id if it needs the database.
- It gets its own `typecheck` and `cf-typegen` scripts; root `typecheck` runs every
  workspace's.
- Auth across workers: this app authorizes, then mints a short-lived HMAC token;
  the second worker only verifies. The token module lives in
  `apps/web/src/lib/server/adapters/realtime-token.ts`; move it to a package both
  import ([realtime.md](realtime.md)).
- Dev and E2E: a `dev` script on port 8788 and a second Playwright `webServer`.
  Expose its URL through a `vars` entry read at request time.
- Deploy: one more `wrangler deploy` step in the CI deploy job. PR previews and
  the bundle-size guardrail cover only this Worker until extended.

## Binding snippets

Paste into `apps/web/wrangler.jsonc` at the top level unless noted.

Smart placement (see [database](database.md#latency)):

```jsonc
"placement": { "mode": "smart" }
```

Custom domain ([deploy](../guides/deploy.md#custom-domain-as-code)):

```jsonc
"routes": [{ "pattern": "app.example.com", "custom_domain": true }]
```

Cached Hyperdrive, appended to the `hyperdrive` array ([database](database.md#query-caching)):

```jsonc
{
	"binding": "HYPERDRIVE_CACHED",
	"id": "__HYPERDRIVE_CACHED_ID__",
	"localConnectionString": "postgresql://postgres:postgres@localhost:5432/app"
}
```

Queues:

```jsonc
"queues": {
	"producers": [{ "binding": "JOBS", "queue": "jobs" }],
	"consumers": [{ "queue": "jobs", "max_retries": 3 }]
}
```

Workflows:

```jsonc
"workflows": [{ "binding": "EXAMPLE_WORKFLOW", "name": "example", "class_name": "ExampleWorkflow" }]
```

KV and R2:

```jsonc
"kv_namespaces": [{ "binding": "KV", "id": "__KV_ID__" }],
"r2_buckets": [{ "binding": "R2", "bucket_name": "__BUCKET_NAME__" }]
```

Workers AI and email:

```jsonc
"ai": { "binding": "AI" },
"send_email": [{ "name": "EMAIL" }]
```

Vars. None is a secret; secrets go through `bunx --bun wrangler secret put`.
`TURNSTILE_SITE_KEY` pairs with the `TURNSTILE_SECRET_KEY` secret,
`PUBLIC_REALTIME_URL` with `REALTIME_SECRET`, and `CREEM_PRODUCT_LIFETIME` is a
one-time product:

```jsonc
"vars": {
	"R2_ACCOUNT_ID": "<account id>",
	"R2_BUCKET": "<bucket>",
	"R2_PUBLIC_URL": "https://cdn.yourdomain.com",
	"EMAIL_FROM": "App <noreply@yourdomain.com>",
	"TURNSTILE_SITE_KEY": "0x<Turnstile site key>",
	"CREEM_PRODUCT_PRO": "prod_<id from the Creem dashboard>",
	"CREEM_PRODUCT_TEAM": "prod_<id from the Creem dashboard>",
	"CREEM_PRODUCT_LIFETIME": "prod_<id from the Creem dashboard>",
	"PUBLIC_POSTHOG_KEY": "phc_<project key>",
	"PUBLIC_POSTHOG_HOST": "https://us.i.posthog.com",
	"PUBLIC_REALTIME_URL": "wss://<your realtime sidecar worker>.workers.dev"
}
```

Observability opt-ins, inside `observability`
([observability](observability.md#platform-workers-logs)). The shipped block keeps
only the app's own lines (invocation logs and traces off, `redact_query_string`
on); turning these on stores each request's client IP, user agent and geo, so
update the privacy notice first:

```jsonc
"observability": {
	"enabled": true,
	"head_sampling_rate": 1,
	"redact_query_string": true,
	"logs": { "enabled": true, "invocation_logs": true },
	"traces": { "enabled": true, "head_sampling_rate": 0.05 }
}
```

Worker Previews inherit nothing from the top level. Inside `previews`, add only
what a preview needs, pointed at preview resources, and never crons, routes or
queue consumers ([deploy](../guides/deploy.md#ci-pipeline)):

```jsonc
"previews": {
	"hyperdrive": [
		{
			"binding": "HYPERDRIVE",
			"id": "__PREVIEW_HYPERDRIVE_ID__",
			"localConnectionString": "postgresql://postgres:postgres@localhost:5432/app"
		}
	],
	"kv_namespaces": [{ "binding": "KV", "id": "<preview-kv-id>" }],
	"r2_buckets": [{ "binding": "R2", "bucket_name": "preview-bucket" }],
	"durable_objects": { "bindings": [{ "name": "COUNTER", "class_name": "Counter" }] }
}
```
