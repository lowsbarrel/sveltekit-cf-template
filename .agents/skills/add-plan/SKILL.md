---
name: add-plan
description: Add or change a subscription plan/tier, adjust plan limits or free trials, or change billing/entitlement behavior in this template. Use when the task mentions plans, tiers, pricing, quotas/limits, trials, upgrades, Creem, or subscription/entitlement logic.
---

# Add or change a plan / billing

Run every command from the repo root.

Follow the "one home per concept" rule (AGENTS.md): plan **structure, limits and
entitlement rules** live in `packages/core/src/billing/domain.ts`; plan **copy** in
`apps/web/src/lib/plan-display.ts` (Paraglide); the plan ↔ Creem **product mapping**
is server-only in `apps/web/src/lib/server/adapters/creem.ts` (`creemProducts`);
**quota enforcement** is `requireWithinLimit` in `packages/core/src/billing/service.ts`.
Read [docs/architecture/plans.md](../../../docs/architecture/plans.md) and
[docs/architecture/billing.md](../../../docs/architecture/billing.md) for the full
picture. Never duplicate a value across these - derive it.

## Clarify first - ask, don't guess

Pricing is the user's decision, not yours. Before editing, confirm the details you don't
already have (`AskUserQuestion`): the tier's **name** and **monthly price** (or one-time
price); **which resources it limits** and to what number (the default limit keys are
`maxTodos` / `maxMembers` - rename to the user's real resources, e.g. projects, seats, API
calls); whether it has a **free trial** and how long; and whether this **replaces or adds
to** the existing tiers (`free`, `pro`, `team`, `lifetime`). Recommend sensible defaults,
but let the user set the numbers.

## Add a new paid tier

1. **Catalog** - add the tier to `PLANS` in `packages/core/src/billing/domain.ts`
   (`priceMonthly`, `trialDays`, `paid: true`, `highlighted`, every key in `limits`; a
   one-time tier sets `oneTime` + `priceOnce` like `lifetime`). Add its id to the key
   union in the `PLANS` record type so `PlanId` includes it.
2. **Creem product id** - add `CREEM_PRODUCT_<TIER>?: string | undefined` to `Env` in
   `apps/web/src/app.d.ts`, add it to the `CreemBindings` pick and to `creemProducts` in
   `apps/web/src/lib/server/adapters/creem.ts`, and set it in the `vars` of
   `apps/web/wrangler.jsonc` (then `bun run generate`).
3. **Copy** - add `plan_<id>_name` and `plan_<id>_tagline` to `apps/web/messages/en.json`,
   add branches in `planName` / `planTagline` (`apps/web/src/lib/plan-display.ts`), then
   `bun run generate`.
4. **Tests** - extend `packages/core/src/billing/domain.spec.ts` (pure) and, if checkout or
   webhook mapping changes, `apps/web/src/lib/server/billing.spec.ts` / `webhook.spec.ts` (workerd).

The pricing page (`/pricing`) and in-app upgrade buttons (`/app/billing`) render from the
catalog, so they pick up the new tier with no further edits.

## Change a limit

1. Edit the number (or `null` for unlimited) in the plan's `limits` in
   `packages/core/src/billing/domain.ts`. To add a **new** limit key, add it to
   `PlanLimits` and give every plan a value.
2. Enforce a new key in the use case that creates the resource:
   `await requireWithinLimit(ports.billing, organizationId, 'yourKey', currentCount)`
   before the write (it throws `limit_reached` → 402). The feature's ports need
   `billing: BillingPorts`, wired in `apps/web/src/lib/server/ports.ts`. `addTodo` in
   `packages/core/src/todos/service.ts` is the worked example.
3. Surface it as a feature bullet in `planFeatures` (`apps/web/src/lib/plan-display.ts`)
   with a `plan_feature_*` message.

## Free trials

Trials are configured **on the Creem product** (a trial period). Creem then creates a
`trialing` subscription, which `isEntitled` already treats as paid. Set `trialDays` in the
catalog for display only ("14-day free trial" via `plan_trial`). No entitlement code
changes are needed.

## Change entitlement / dunning behavior

- Which statuses grant access: `ENTITLED_STATUSES` in `packages/core/src/billing/domain.ts`
  (e.g. add `past_due` to give a dunning grace period).
- The time backstop: `ENTITLEMENT_GRACE_MS` in the same file (how long past
  `currentPeriodEnd` access survives a missed terminal webhook).
- Which Creem events are persisted: `SUBSCRIPTION_EVENTS` and `subscriptionFromEvent` in
  `apps/web/src/lib/server/adapters/creem.ts`. Keep `applyWebhookEvent`'s ordering guards
  (`packages/core/src/billing/service.ts`) intact - they stop a superseded subscription's
  late events from clobbering a live one.

## Definition of done

`bun run generate`, then `bun run lint && bun run typecheck && bun run check:invariants &&
bun run check:deps && bun run test` all green. If you added an `env` var, it's typed in
`apps/web/src/app.d.ts` (not `worker-configuration.d.ts`, which is generated). Land it
through a branch + PR (AGENTS.md "Git & PRs"); don't commit to `main` unless asked.
