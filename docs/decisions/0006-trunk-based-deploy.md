# 0006 Trunk-based deploy with flags and versioned rollback

Status: accepted

## Context

One Worker, one database, small teams. Release branches and staging environments
add merge debt and delay without making a release safer.

## Decision

- **Trunk-based**: `main` is the only long-lived branch; squash-merged PRs pass
  one required check, `ci`.
- **Every merge deploys**: migrations first, then `wrangler deploy`, then
  read-only smoke checks.
- **Flags release**: risky work ships dark and turns on by rollout percentage
  ([flags](../architecture/flags.md)).
- **Versioned rollback**: every deploy is an immutable Worker version;
  `bun run deploy:rollback` shifts traffic back. Canary through
  `deploy:canary` and `deploy:promote`.
- **Previews**: Worker Previews per PR, after the gate, torn down on close.
- Migrations are expand, migrate, contract, so the previous version keeps working.

## Alternatives

| Option                         | Why not                                                     |
| ------------------------------ | ----------------------------------------------------------- |
| Release branches               | Long-lived divergence; a flag gives the same control        |
| Workers Builds / dashboard Git | Previews would run before the gate                          |
| Durable Objects in this Worker | A DO class change cannot canary or roll back; use a sidecar |

## Consequences

- A staging environment with a manual gate is documented as opt-in.
- See [deploy](../guides/deploy.md).
