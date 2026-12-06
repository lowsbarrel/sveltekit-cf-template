# Adding a feature

The recipe: table, core feature (domain, ports, validation, service), repository,
wiring, route, UI, tests. `todos` is the worked example; diff yours against it and
delete it once you have your own. The shape is explained in
[architecture/overview.md](../architecture/overview.md).

The `add-feature` skill (`/add-feature`) drives this recipe for an agent, including
the durable workflow + SSE variant; `add-plan` covers billing.

## 1. Table: `apps/web/src/lib/server/db/schema.ts`

Singular snake_case in SQL, camelCase in TS, the shared `timestamps`, an owner
foreign key:

```ts
export const todo = pgTable('todo', {
	id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
	title: text('title').notNull(),
	done: boolean('done').notNull().default(false),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	...timestamps
});
```

Org-scoped: reference `organization.id` instead (step 7). Money or precise
quantities: `decimalNumeric` from `apps/web/src/lib/server/db/types.ts`
([database](../architecture/database.md#money-and-precision)).

```sh
bun run db:generate   # migration into apps/web/drizzle/, committed, never hand-edited
bun run db:migrate
```

Add the table to `apps/web/tests/isolate-db.ts`. A missing table leaks rows
between tests.

## 2. Domain and ports: `packages/core/src/todos/`

`domain.ts` holds the entity and its rules; it imports no framework:

```ts
export interface Todo {
	id: number;
	title: string;
	done: boolean;
}
```

`ports.ts` names what the use cases need, nothing about how it is stored:

```ts
import type { BillingPorts } from '../billing/ports';
import type { OrganizationPorts } from '../organizations/ports';
import type { Todo } from './domain';

export interface TodoRepository {
	list(userId: string): Promise<Todo[]>;
	count(userId: string): Promise<number>;
	add(userId: string, title: string): Promise<Todo>;
	setDone(userId: string, id: number, done: boolean): Promise<Todo | null>;
	lockedForUser<T>(userId: string, run: (tx: TodoRepository) => Promise<T>): Promise<T>;
}

export interface TodoPorts {
	todos: TodoRepository;
	billing: BillingPorts;
	organizations: OrganizationPorts;
}
```

## 3. Validation: `validation.ts`

Schemas are born in the use case, not derived from the table
([ADR 0007](../decisions/0007-validation-in-use-case.md)):

```ts
import { z } from 'zod';

export const todoTitle = z.string().trim().min(1).max(200);

export const addTodoInput = z.object({
	organizationId: z.string().trim().min(1).max(255),
	title: todoTitle
});

export const setTodoDoneInput = z.object({
	id: z.coerce.number().int().positive(),
	done: z.union([z.boolean(), z.stringbool()])
});
```

## 4. Service: `service.ts`

Use cases take `(ports, actor, input: unknown)`, parse, authorize, call ports and
throw `AppError`:

```ts
import { AppError } from '@template/errors/app-error';
import { parse } from '@template/errors/parse';
import { requireWithinLimit } from '../billing/service';
import type { Actor } from '../organizations/domain';
import { requireMember } from '../organizations/service';
import type { Todo } from './domain';
import type { TodoPorts } from './ports';
import { addTodoInput, setTodoDoneInput } from './validation';

export function listTodos(ports: TodoPorts, actor: Actor): Promise<Todo[]> {
	return ports.todos.list(actor.id);
}

export async function addTodo(ports: TodoPorts, actor: Actor, input: unknown): Promise<Todo> {
	const { organizationId, title } = parse(addTodoInput, input);
	await requireMember(ports.organizations, actor, organizationId);
	return ports.todos.lockedForUser(actor.id, async (todos) => {
		await requireWithinLimit(
			ports.billing,
			organizationId,
			'maxTodos',
			await todos.count(actor.id)
		);
		return todos.add(actor.id, title);
	});
}

export async function setTodoDone(ports: TodoPorts, actor: Actor, input: unknown): Promise<Todo> {
	const { id, done } = parse(setTodoDoneInput, input);
	const updated = await ports.todos.setDone(actor.id, id, done);
	if (!updated) throw new AppError('not_found', 'Todo not found');
	return updated;
}
```

- Scope every query by the actor or org; someone else's row looks missing.
- Metered resource: the `limit_reached` (402) check before the write, with count, check
  and insert under one advisory lock (`lockedForUser`) so concurrent requests cannot
  overshoot; limits live in `packages/core/src/billing/domain.ts` ([plans](../architecture/plans.md)).
- Independent port calls go through `Promise.all`.
- Post-response work goes through a port backed by `waitUntil` (the `defer` port),
  never awaited inline.

## 5. Repository and wiring

Implement the port with Drizzle in
`apps/web/src/lib/server/db/repositories/todos.ts`, then add it to the feature's
ports in `apps/web/src/lib/server/ports.ts` (the `Ports` interface and
`buildPorts`). Routes reach it as `ctx.todos`. Fresh reads use the uncached
client; only staleness-tolerant reads use the cached one
([database](../architecture/database.md)).

## 6. Route: `apps/web/src/routes/app/(main)/<feature>/+page.server.ts`

Loads wrap the use case in `actorLoad`, form actions in `formAction`; both hand
you `ctx` and the `actor` and map `AppError` to the HTTP response. The real
todos route (`apps/web/src/routes/app/(main)/+page.server.ts`):

```ts
import { addTodo, listTodos, setTodoDone } from '@template/core/todos/service';
import * as m from '#lib/paraglide/messages.js';
import { formAction } from '#lib/server/form-action.js';
import { actorLoad } from '#lib/server/http.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = actorLoad(async (ctx, { actor }) => ({
	todos: await listTodos(ctx.todos, actor)
}));

export const actions: Actions = {
	add: formAction(async (ctx, { actor, form, event }) => {
		await addTodo(ctx.todos, actor, {
			organizationId: event.locals.session?.activeOrganizationId,
			title: form.get('title')
		});
		return { message: m.todo_added() };
	}),
	toggle: formAction((ctx, { actor, form }) =>
		setTodoDone(ctx.todos, actor, { id: form.get('id'), done: form.get('done') })
	)
};
```

- An action that returns nothing answers `{ ok: true }`; errors come back via
  `fail` with the `AppError` code.
- Org-scoped loads take the org from `activeOrganizationId(event.locals)` (404
  when none is active); see `apps/web/src/routes/app/(main)/notes/+page.server.ts`.
- JSON endpoints (`+server.ts`) use `actorJson` from the same `#lib/server/http.js`.
- A load returns only devalue-serializable data; layout loads fetch in one parallel
  round and never track `url`.

## 7. Org-scoped resources

1. Add the actions to the statements in `packages/core/src/organizations/domain.ts`
   (e.g. `report: ['create', 'delete']`) and grant them per role. The file is
   shared with the browser, so UI and enforcement agree.
2. In the use case, before touching data:
   `await requirePermission(ports.organizations, actor, organizationId, { report: ['create'] })`
   (`packages/core/src/organizations/service.ts`). It loads membership through the
   port and throws `forbidden`.
3. For an RLS backstop, route the repository through `withTenant`
   ([multi-tenancy](../architecture/multi-tenancy.md#extending-rls-to-another-table)).
4. UI may hide a button with `can(role, { report: ['create'] })` from the domain file;
   that is never enforcement.

## 8. UI

Use primitives from `@template/ui` and tokens only ([DESIGN.md](../../DESIGN.md)).
Forms are plain `<form method="POST" action="?/add" use:enhance>`; when the form
must clear or keep its fields, say so: `use:enhance={() => ({ update }) => update({ reset: true })}`
(see `apps/web/src/routes/app/(main)/CreateForm.svelte`).
Strings go in `apps/web/messages/en.json`, then `bun run generate`, then
`{m.todo_added()}` ([i18n](i18n.md)). A component used by one route lives next to it.

## 9. Tests

- `packages/core/src/todos/validation.spec.ts`: pure, `node` project. Property
  tests (fast-check) over the schemas.
- `apps/web/src/lib/server/todos.spec.ts`: `workers` project, workerd and real
  Postgres, calls the use cases through `buildPorts`. Cover the authorization case.
- HTTP behaviour (redirects, headers): extend `apps/web/e2e/`.

## Done

```sh
bun run lint && bun run typecheck && bun run check:invariants && bun run check:deps && bun run test
```

- [ ] Table, migration, `isolate-db.ts`
- [ ] `domain.ts`, `ports.ts`, `validation.ts`, `service.ts`
- [ ] Repository + `buildPorts`
- [ ] Thin route, UI from `@template/ui`, strings in `apps/web/messages/en.json`
- [ ] Permission statements if org-scoped
- [ ] Validation spec + workerd integration spec with the authorization case
