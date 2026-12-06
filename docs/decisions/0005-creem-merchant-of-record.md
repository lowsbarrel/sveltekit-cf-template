# 0005 Creem as merchant of record

Status: accepted

## Context

Selling subscriptions worldwide means VAT and sales tax collection, remittance and
chargeback handling. The template bills organizations, not users, and keeps
authorization in use cases.

## Decision

- **Creem is the merchant of record**: it hosts checkout, holds card data,
  remits tax and absorbs chargebacks.
- **The official `creem` SDK** behind `apps/web/src/lib/server/adapters/creem.ts`;
  billing use cases in `packages/core/src/billing/`.
- **Billing is per organization**: one `subscription` row per org, one-time
  purchases in `purchase`; owners and admins manage it.
- Webhooks are HMAC-verified, idempotent through `webhook_event`, store Creem's
  status verbatim; a resync action repairs a missed webhook.

## Alternatives

| Option                  | Why not                                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| `@creem_io/better-auth` | Bills per user and its cancel and portal endpoints carry no role check |
| Stripe                  | Not a merchant of record; tax registration and remittance fall on you  |

## Consequences

- Legal pages name Creem as seller of record.
- Bot Fight Mode must be off for webhook delivery.
- See [billing](../architecture/billing.md) and [plans](../architecture/plans.md).
