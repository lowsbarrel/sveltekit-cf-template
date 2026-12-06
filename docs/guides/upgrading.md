# Upgrading a fork

The template is a git repository, not a package dependency. You upgrade by pulling the
upstream template's later commits into your fork and merging them onto an upgrade
branch. There is no updater to run; the mechanism is a git remote plus a
deterministic rule for resolving the conflicts a fork guarantees.

`bun scripts/upgrade-template.ts` automates the mechanical steps below and
stops before the commit. The `upgrade-template` skill drives the same flow for an
agent. This doc is the canonical detail both defer to.

## Why conflicts are guaranteed

Making the template yours renames the identity token `sveltekit-cf-template` and fills in the
`__HYPERDRIVE_ID__` placeholder across the root `package.json`, `apps/web/src/` and
`apps/web/wrangler.jsonc` (CI greps these case-insensitively). Those exact spots are also
where the template evolves, so every upgrade WILL conflict there. That is
expected, not a failure: the rule below turns it into a deterministic resolution.

## Prerequisites

- A clean working tree (`git status --porcelain` empty). Stash or commit first.
- Do the merge on a fresh `upgrade/<date>` branch, never on `main`.
- Upgrade early and often. A fork that skips many releases has a distant merge
  base and a proportionally larger conflict set.

## Steps

1. **Add the template remote (one time, idempotent).** Guard it so re-running is
   a no-op:

   ```sh
   git remote get-url template >/dev/null 2>&1 || \
     git remote add template git@github.com:lowsbarrel/sveltekit-cf-template.git
   ```

2. **Fetch.** An up-to-date fetch is a no-op.

   ```sh
   git fetch template
   ```

3. **Branch off your `main`.**

   ```sh
   git switch -c upgrade/$(date +%F)
   ```

4. **Merge the template.** Onto the upgrade branch, never onto `main`:

   ```sh
   git merge --no-commit --no-ff template/main
   ```

   For a linear history, `git rebase template/main` is the alternative; the same
   conflict-classification rule applies to each replayed commit.

## Classifying conflicts

Every conflicted file falls into one of three buckets. Resolve by bucket:

| Bucket                     | Rule                 | What lives here                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Template infra**         | take **theirs**      | `docs/`, `DESIGN.md`, `AGENTS.md`, `.github/`, `scripts/`, `apps/web/scripts/`, root tooling config (`lefthook.yml`, `oxlint.config.ts`, `bunfig.toml`, tsconfig), vite/wrangler non-identity config, `packages/errors/`, `packages/ui/` primitives, `apps/web/src/lib/server` plumbing (`container.ts`, `adapters/auth.ts`, `db/tenant.ts`), `.agents/skills/` |
| **Project business logic** | keep **ours**        | `packages/core/src/<your-features>/`, your repositories, your routes, your schema tables, your `apps/web/messages/en.json` keys, your `packages/core/src/billing/domain.ts` values                                                                                                                                                                              |
| **Identity tokens**        | always keep **ours** | root `package.json` name, `apps/web/wrangler.jsonc` name, `apps/web/src/lib/site.ts`, and anywhere you renamed `sveltekit-cf-template` or filled in `__HYPERDRIVE_ID__`                                                                                                                                                                                         |

Never reintroduce `sveltekit-cf-template` or `__HYPERDRIVE_ID__`; CI's case-insensitive grep
rejects them. When a file mixes template infra with your edits, merge by hand:
take the upstream change, reapply your identity/business edits on top.

Ambiguous business-logic conflicts (a file that is both a template feature you
extended and something upstream reworked) need judgment. Stop and decide
deliberately; do not blanket-resolve.

For a fork created before the workspace move: the template moved `app/` to
`apps/web/` and services into `packages/core`. git's rename detection carries
edits to moved files; a file your fork added under `app/` is not moved for you,
so `git mv` it into `apps/web/` by hand, and port your services to the feature
shape ([adding-features](adding-features.md)).

## Migrations

Pulling template migrations arrives as committed `.sql` files under `apps/web/drizzle/`
plus a conflicting `apps/web/drizzle/meta/_journal.json`. Do NOT run `bun run db:generate`
for them - they are already generated.

1. Reconcile `apps/web/drizzle/meta/_journal.json` by hand: merge both entry lists in
   `idx`/`tag` order so every migration appears exactly once with a monotonic
   `idx`. A naive text merge corrupts the journal and breaks `bun run db:migrate`.
2. Re-check ordering against your own migrations. Template migrations are
   expand/contract-safe, so they apply over a live schema, but if your fork
   altered a table the template also changed, that is a genuine conflict no
   script can resolve - review it by hand.
3. Then `bun run db:migrate`.

## Resurfacing deletions

Features you deleted (`todos`) return as modify/delete
conflicts. Keep them deleted:

```sh
git rm <path>
```

## Review

The merge is left staged and uncommitted on purpose - semantic conflicts need
human judgment before it lands.

1. Run the full gate (Docker required for `bun run db:up`):

   ```sh
   bun run db:up
   bun run lint && bun run typecheck && bun run check:invariants && bun run check:deps && bun run check:secrets && bun run test
   ```

2. Open a PR, verify on its preview URL, and run `/code-review` on the diff.
3. Commit and merge only once green.

## Idempotency

Remote add is guarded; an up-to-date fetch and merge are no-ops. Re-running the
flow when nothing upstream changed does nothing.
