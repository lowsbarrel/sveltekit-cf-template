# Durable feature with live SSE progress

Blueprint for a feature whose work is long/multi-step/retryable and whose frontend shows
live progress. It uses a **Cloudflare Workflow** for the durable work and an **SSE**
endpoint that streams progress by polling the database - no Durable Objects held for state.
Adapt the names (`jobs`/`report`) to your feature. Example: generating a report.

Architecture: **start action** calls a use case that creates a `job` row and starts a
Workflow instance through a port → **Workflow** runs idempotent steps, each calling a use
case with fresh ports → **SSE endpoint** streams the row's status → **page** renders it via
`eventStream` (`#lib/event-stream.js`). Paths are repo-relative; commands run from the root.

**What exists vs what you create.** Already in the repo and reused as is: `sseResponse`
(`apps/web/src/lib/server/sse.ts`), `eventStream` (`apps/web/src/lib/event-stream.ts`),
`withTrace` (`apps/web/src/lib/server/adapters/trace.ts`), `buildPorts`, `formAction`,
and the `workflows/example.ts` + `routes/app/notifications/stream/+server.ts` patterns.
Every `jobs` / `report` file below (table, `packages/core/src/jobs/*`,
`repositories/jobs.ts`, `adapters/report-workflow.ts`, `workflows/report.ts`, the
`jobs/[id]/stream` route, the specs) does **not** exist yet: you create it.

## 1. Progress table - `apps/web/src/lib/server/db/schema.ts`

```ts
export const job = pgTable('job', {
	id: text('id').primaryKey(),
	organizationId: text('organization_id')
		.notNull()
		.references(() => organization.id, { onDelete: 'cascade' }),
	kind: text('kind').notNull(),
	status: text('status').notNull().default('queued'),
	progress: integer('progress').notNull().default(0),
	result: text('result'),
	...timestamps
});
```

`id` doubles as the Workflow instance id; `status` is `queued | running | done | failed`.
Then `bun run db:generate` + `bun run db:migrate`, and add `job` to
`apps/web/tests/isolate-db.ts`.

## 2. Core feature - `packages/core/src/jobs/`

`domain.ts`:

```ts
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';
export interface Job {
	id: string;
	organizationId: string;
	kind: string;
	status: JobStatus;
	progress: number;
	result: string | null;
}
export const isTerminal = (status: JobStatus) => status === 'done' || status === 'failed';
```

`ports.ts`:

```ts
import type { OrganizationPorts } from '../organizations/ports';
import type { Job, JobStatus } from './domain';

export interface JobRepository {
	create(input: { id: string; organizationId: string; kind: string }): Promise<Job>;
	find(id: string, organizationId: string): Promise<Job | null>;
	update(id: string, patch: { status?: JobStatus; progress?: number; result?: string }): Promise<void>;
}

export interface JobPorts {
	jobs: JobRepository;
	organizations: OrganizationPorts;
	runner: { start(job: Job): Promise<void> };
}
```

`validation.ts`:

```ts
import { z } from 'zod';

export const startJobInput = z.object({ organizationId: z.string().min(1), kind: z.literal('report') });
export const jobRef = z.object({ organizationId: z.string().min(1), id: z.string().min(1) });
```

`service.ts`:

```ts
import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import { requireMember } from '../organizations/service';
import type { Actor } from '../organizations/domain';
import type { JobPorts } from './ports';
import { jobRef, startJobInput } from './validation';

export async function startJob(ports: JobPorts, actor: Actor, input: unknown) {
	const { organizationId, kind } = parse(startJobInput, input);
	await requireMember(ports.organizations, actor, organizationId);
	const job = await ports.jobs.create({ id: crypto.randomUUID(), organizationId, kind });
	await ports.runner.start(job);
	return job;
}

export async function getJob(ports: JobPorts, actor: Actor, input: unknown) {
	const { organizationId, id } = parse(jobRef, input);
	await requireMember(ports.organizations, actor, organizationId);
	const job = await ports.jobs.find(id, organizationId);
	if (!job) throw new AppError('not_found', 'Job not found');
	return job;
}

export function setJobProgress(ports: Pick<JobPorts, 'jobs'>, id: string, patch: Parameters<JobPorts['jobs']['update']>[1]) {
	return ports.jobs.update(id, patch);
}
```

`startJob` and `getJob` authorize with `requireMember`; `getJob` is org-scoped, so someone
else's job is a 404. `setJobProgress` runs from Workflow steps without an `Actor` (the job
was authorized at creation) and is a plain update, so a step re-running is harmless.

## 3. Repository, adapter and wiring

- `apps/web/src/lib/server/db/repositories/jobs.ts`: `jobRepository(db): JobRepository`
  with Drizzle, scoping `find` by `organizationId` (mirror `repositories/todos.ts`).
  Register it in `repositories()` in `apps/web/src/lib/server/db/repo.ts`.
- `apps/web/src/lib/server/adapters/report-workflow.ts`: the binding stays behind the port.

  ```ts
  import type { JobPorts } from '@template/core/jobs/ports';

  export function reportRunner(binding: Workflow): JobPorts['runner'] {
  	return {
  		async start(job) {
  			await binding.create({ id: job.id, params: { jobId: job.id } });
  		}
  	};
  }
  ```

  The instance id is the job id, so a double-submit can't double-start.

- `apps/web/src/lib/server/ports.ts`: add `jobs: JobPorts` to `Ports` and, in
  `buildPorts`, `jobs: { jobs: repos.jobs, organizations, runner: reportRunner(bindings.REPORT_WORKFLOW) }`.
- `apps/web/wrangler.jsonc`: add the binding (snippet in
  [docs/architecture/cloudflare.md](../../../../docs/architecture/cloudflare.md#binding-snippets)),
  then `bun run generate`:

  ```jsonc
  "workflows": [{ "binding": "REPORT_WORKFLOW", "name": "report", "class_name": "ReportWorkflow" }]
  ```

## 4. Workflow - `apps/web/src/lib/server/workflows/report.ts`

Mirror `workflows/example.ts`: steps orchestrate only, each builds fresh ports with
`buildPorts(env)` inside `withTrace` and closes them, each is idempotent.

```ts
import { setJobProgress } from '@template/core/jobs/service';
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { withTrace } from '../adapters/trace';
import { buildPorts, type Ports } from '../ports';

export interface ReportPayload {
	jobId: string;
}

function withPorts<T>(env: Env, trace: string, run: (ports: Ports) => Promise<T>): Promise<T> {
	return withTrace(trace, { workflow: 'report' }, async () => {
		const composition = buildPorts(env);
		try {
			return await run(composition.ports);
		} finally {
			await composition.close();
		}
	});
}

export class ReportWorkflow extends WorkflowEntrypoint<Env, ReportPayload> {
	override async run(event: Readonly<WorkflowEvent<ReportPayload>>, step: WorkflowStep) {
		const { jobId } = event.payload;
		const progress = (patch: Parameters<typeof setJobProgress>[2]) =>
			withPorts(this.env, event.instanceId, (ports) => setJobProgress(ports.jobs, jobId, patch));
		try {
			await step.do('start', () => progress({ status: 'running', progress: 0 }));
			for (const pct of [25, 50, 75]) {
				await step.do(`work ${pct}`, async () => {
					// call an idempotent use case for this slice, then:
					await progress({ progress: pct });
				});
			}
			await step.do('finish', () =>
				progress({ status: 'done', progress: 100, result: JSON.stringify({ ok: true }) })
			);
		} catch (e) {
			await step.do('mark failed', () => progress({ status: 'failed', result: String(e) }));
		}
	}
}
```

The catch records a terminal failure so the SSE stream ends instead of rethrowing.
Re-export the class from `apps/web/src/worker.ts`, next to `ExampleWorkflow`:

```ts
export { ReportWorkflow } from './lib/server/workflows/report';
```

## 5. Start action - the feature's `+page.server.ts`

```ts
import { startJob } from '@template/core/jobs/service';
import { formAction } from '#lib/server/form-action.js';
import type { Actions } from './$types';

export const actions: Actions = {
	start: formAction(async (ctx, { actor, event }) => {
		const job = await startJob(ctx.jobs, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			kind: 'report'
		});
		return { jobId: job.id };
	})
};
```

## 6. SSE endpoint - `apps/web/src/routes/app/jobs/[id]/stream/+server.ts`

Reuse `sseResponse` (`#lib/server/sse.js`), as `routes/app/notifications/stream/+server.ts`
does. The request's ports read through `db` (always fresh, never `dbCached`). Bounded per
connection; the client reconnects for longer jobs.

```ts
import { isTerminal } from '@template/core/jobs/domain';
import { getJob } from '@template/core/jobs/service';
import { httpError } from '@template/errors/http';
import { actorFromLocals } from '#lib/server/actor.js';
import { requireCtx } from '#lib/server/container.js';
import { sseResponse } from '#lib/server/sse.js';
import type { RequestHandler } from './$types';

const POLL_MS = 1000;
const STREAM_MAX_MS = 5 * 60_000;

export const GET: RequestHandler = async ({ locals, params }) => {
	const actor = actorFromLocals(locals);
	const { jobs } = requireCtx(locals);
	const ref = { organizationId: locals.session?.activeOrganizationId, id: params.id };
	try {
		await getJob(jobs, actor, ref);
	} catch (e) {
		return httpError(e);
	}

	return sseResponse(
		async (send, open) => {
			for (let elapsed = 0; elapsed < STREAM_MAX_MS && open(); elapsed += POLL_MS) {
				const job = await getJob(jobs, actor, ref);
				send({ data: { status: job.status, progress: job.progress, result: job.result } });
				if (isTerminal(job.status)) return;
				const { promise, resolve } = Promise.withResolvers();
				setTimeout(resolve, POLL_MS);
				await promise;
			}
		},
		{ event: 'jobs_stream', fields: { jobId: params.id } }
	);
};
```

The first `getJob` turns a forbidden or missing job into a proper HTTP error before the
stream opens; `sseResponse` sets `cache-control: no-cache, no-transform` (never `s-maxage`).

## 7. Frontend - the feature's `+page.svelte`

```svelte
<script lang="ts">
	import Progress from '@template/ui/components/ui/Progress.svelte';
	import { eventStream } from '#lib/event-stream.js';
	import * as m from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
	let status = $state('queued');
	let progress = $state(0);

	$effect(() => {
		const jobId = form?.jobId;
		if (!jobId) return;
		const stream = eventStream({
			url: () => `/app/jobs/${jobId}/stream`,
			onMessage: (data) => {
				const job = JSON.parse(data);
				status = job.status;
				progress = job.progress;
				if (job.status === 'done' || job.status === 'failed') stream.close();
			},
			onLost: () => (status = 'failed')
		});
		return () => stream.close();
	});
</script>

<div role="status" aria-live="polite" class="space-y-2">
	<Progress value={progress} label={m.job_progress()} />
	<p class="text-sm text-muted-foreground">{m.job_status({ status, progress })}</p>
</div>
```

The `$effect` syncs with an external system (the stream), which is its sanctioned use.
Add `job_progress` / `job_status` to `apps/web/messages/en.json`, then `bun run generate`.

## Constraints & testing

- **Idempotency** - steps may re-run; `setJobProgress` is a plain update, so re-runs are
  safe. The deterministic instance id (= job id) stops a retried submit double-starting.
- **Freshness** - the SSE loop reads through `db`, never `dbCached`, or progress would lag.
- **Duration** - each connection is bounded (`STREAM_MAX_MS`); `eventStream` reconnects and
  the loop resumes from the current row, so long jobs still stream to completion.
- **Rate limiting** - one stream is one request, well under the per-IP limit; no change needed.
- **Preview URLs** - Workflows run on Durable-Object-backed infra; Worker Previews support
  them, so PR previews work normally.
- **Tests** - a fast-check spec over the schemas in
  `packages/core/src/jobs/validation.spec.ts` (`node` project), and
  `apps/web/src/lib/server/jobs.spec.ts` (`workers` project) with `buildPorts(env)`
  against Postgres and a `runner` fake, including the "other org gets 404" case. The
  Workflow is thin orchestration; keep the logic in use cases so it is what's under test.
- **Local** - the SSE route works in `bun run dev`; the Workflow binding needs
  `bun run --filter @template/web preview` (wrangler dev).
