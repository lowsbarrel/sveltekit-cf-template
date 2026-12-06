# Observability

## Logging

Runtime code logs through `log.info|warn|error(event, fields)` from
`@template/errors/log` (`packages/errors/src/log.ts`): one JSON object per
line, event names in snake_case (`email_skipped`, `billing_webhook_applied`,
`cron_purge`), flat fields, and an `Error` field serialized with name, message,
code, stack and cause. Raw `console.*` outside that module fails oxlint. Never
log email bodies, tokens or passwords.

`configureLog({ sink, context })` swaps the sink and sets a context function;
every record carries the fields `logContext()` returns. `log` drops any `ip`,
`ipAddress`, `userAgent` or `user_agent` field, so a client's IP or user agent
never reaches a log line.

## Traces

`apps/web/src/lib/server/adapters/trace.ts` keeps the context in an
`AsyncLocalStorage` (the `nodejs_als` compatibility flag): `installTrace()`
plugs it into `configureLog`, and `withTrace(trace, fields, run)` runs `run`
with `{ trace, ...fields }` on every log line inside it. Requests are traced in
`apps/web/src/hooks.server.ts`: `installTrace()` at module level and a first
handle, `handleTrace`, that runs `resolve` inside `withTrace` with the request's
`cf-ray` (the SvelteKit server bundle carries its own copy of the logger, so the
trace has to be installed there). `apps/web/src/worker.ts` passes `fetch` straight
to `kit.fetch`, calls `installTrace()` for its own copy, and runs each cron in
`withTrace(null, { cron })` (a fresh trace; logs `cron_purge` or `cron_failed`).
Workflow steps run in `withTrace(event.instanceId, { workflow: 'example' })`
(`apps/web/src/lib/server/workflows/example.ts`).

`handleError` (`@template/errors/http`, re-exported from
`apps/web/src/hooks.server.ts`) logs every unexpected error as `unhandled_error`
with an `id` and returns only that id to the client. The id is the request's
trace, the Ray ID Cloudflare shows, so a screenshot finds every log line of that
request. `failFrom` and `apiError` log an `AppError` of 500 or more the same
way; `AppError`s below 500 are expected outcomes and are not logged.

## Platform: Workers Logs

`observability` in `apps/web/wrangler.jsonc` keeps only the app's own log
lines: logs on at `head_sampling_rate` 1, `invocation_logs` off, `traces` off,
`redact_query_string` on, plus `upload_source_maps`. An invocation log stores
every request's client IP, user agent, city, postal code, coordinates and ASN,
and a trace's root span the user agent, city and ASN, so neither is kept; the
app's lines carry none of them. Sampling stays at 1 because what is left is
errors, streams and cron lines, which must not be dropped. The default sink
writes each record as an object, so Workers Logs indexes every field, queryable
in the dashboard Query Builder with source-mapped stack traces. Retention is 7
days.

Opting into invocation logs or traces (and their privacy cost) is a snippet in
[cloudflare.md](cloudflare.md#binding-snippets). Beyond 7 days or to Sentry,
Grafana, Honeycomb, R2 or S3: OpenTelemetry export, Workers Logpush or a Tail
Worker.

## Tracing and error tracking

- [Automatic tracing](https://developers.cloudflare.com/workers/observability/traces/)
  instruments Hyperdrive, KV, R2 and fetch with no code change and
  [exports OTLP](https://developers.cloudflare.com/workers/observability/exporting-opentelemetry-data/)
  (Honeycomb, Grafana, Axiom, Pydantic Logfire).
- [`@pydantic/logfire-cf-workers`](https://github.com/pydantic/logfire-js) wraps
  the handlers in `apps/web/src/worker.ts`.
- [`@sentry/sveltekit`](https://docs.sentry.io/platforms/javascript/guides/cloudflare/frameworks/sveltekit/)
  via `initCloudflareSentryHandle` in `hooks.server.ts` (needs a DSN).

## Streams

Every SSE stream logs `<event>_open` and `<event>_close` (`<event>_error` on a
failed pump) with `frames`, `ms` and
`cancelled`; open minus close is the live connection count
([streaming](streaming.md#what-it-costs)).

## Releases

`kit.version.name` is the build's git SHA; track releases by SHA in Workers Logs
([deploy](../guides/deploy.md#versioning-and-the-update-prompt)).

## Debugging

- `bun run dev`: SSR through Vite with Miniflare-backed bindings, not workerd. The
  "Dev: full stack" launch config gives breakpoints in loads and endpoints.
- `bun run --filter @template/web preview`: code runs in workerd; "Attach to
  workerd" (inspector on 9229).
- Tests: "Debug current test file" (workerd) or "Debug current component test"
  (Chromium), both on inspector 9229.
