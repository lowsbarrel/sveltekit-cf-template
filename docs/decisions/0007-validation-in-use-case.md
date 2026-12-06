# 0007 Validation born in the use case

Status: accepted

## Context

Input schemas were derived from Drizzle tables with `drizzle-zod`
(`createInsertSchema`). That ties use case input to storage columns and makes
core depend on the ORM.

## Decision

- **Each feature's `validation.ts` declares Zod schemas** for its use case input,
  importing only its `domain.ts` and `zod`.
- **Use cases take `input: unknown`** and call `parse(schema, input)` from
  `@template/errors/parse`, which throws `AppError('invalid')` with field errors.
- `drizzle-zod` is removed.

## Alternatives

| Option             | Why not                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| `drizzle-zod`      | Core would import the schema; input shape follows storage, not the use case |
| Validate in routes | Every caller (route, cron, workflow) would need to repeat it                |

## Consequences

- A column change and a schema change are two edits; workerd specs catch drift.
- Limits shared with storage (lengths) live as constants in `domain.ts`.
