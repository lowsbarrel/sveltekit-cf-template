# 0002 Bun-only toolchain

Status: accepted

## Context

The template needed Node 24 for scripts (`.mjs`), ran ESLint and Prettier,
installed git hooks through `.githooks` and `core.hooksPath`, and kept one
package under `app/` with its own lockfile. Two runtimes meant two version pins
and two sets of behaviour.

## Decision

- **mise pins Bun** (`mise.toml`, `bun = "1.4.4"`); Node is not installed.
- **Bun workspaces** (`apps/*`, `packages/*`) with one root `bun.lock`
  (`lockfileVersion` 1, which Dependabot reads).
- **Every CLI runs as `bunx --bun <cli>`**; scripts are `.ts` run by `bun`;
  configs are TS or JSON.
- **`bun fmt`** formats (settings in `bunfig.toml`), **oxlint** lints
  (`oxlint.config.ts`), **lefthook** runs hooks (`lefthook.yml`).
- Repo checks: sherif, dependency-cruiser, knip, jscpd, and the root
  `scripts/check-invariants.ts` runner.

## Alternatives

| Option                    | Why not                                                                    |
| ------------------------- | -------------------------------------------------------------------------- |
| Node + Bun                | Two runtimes to pin; scripts behaved differently under each                |
| ESLint + Prettier         | Slower, two configs and a plugin stack for what oxlint and `bun fmt` cover |
| `.githooks` shell scripts | No staged-file globs, no parallel jobs, no pre-push stage                  |

## Consequences

- No script is named `check`; typechecking is `bun run typecheck`.
- Supply-chain policy (`minimumReleaseAge`, trusted dependencies) lives in
  `bunfig.toml` and `package.json` ([security](../architecture/security.md#secrets-and-supply-chain)).
