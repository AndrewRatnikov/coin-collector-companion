# Render's migrate step connects through Neon's direct address, not the pooler

- **Status:** Accepted
- **Date:** 2026-12-31
- **Source:** failed Render deploy on 2026-12-25 (P1002)
- **Code:** `render.yaml`, `apps/web/src/lib/render-build-migrations.test.ts`

## Context

`prisma migrate deploy` ran in the Render build with the app's `DATABASE_URL`, Neon's pooled address. On 2026-12-25 a deploy failed with P1002: it timed out after 10 seconds waiting for Prisma's advisory lock. A manual retry worked. The lock belongs to one database session, and a pooler doesn't keep a client on one session. The risk was noted in [2026-11-15-render-build-applies-migrations](2026-11-15-render-build-applies-migrations.md).

## Decision

The migrate step in `buildCommand` is `DATABASE_URL="$DIRECT_DATABASE_URL" pnpm --filter api exec prisma migrate deploy`. `DIRECT_DATABASE_URL` is a `sync: false` variable set by hand on Render: the production address without `-pooler`. The running API keeps the pooled `DATABASE_URL`. There is no fallback: without the variable the step has no address, the build fails and the previous deploy keeps serving.

## Alternatives considered

- **Read `DIRECT_DATABASE_URL` in `prisma.config.ts`** (Neon's guide): a value saved in `.env` would win over the `DATABASE_URL='...'` passed inline for a deliberate production command, so the command could run on the wrong database.
- **Use the direct address for the app too:** loses connection pooling.
- **Turn the advisory lock off:** two overlapping deploys could then migrate at once.

## Consequences

- `DIRECT_DATABASE_URL` must be set on Render before this is merged, and changed together with `DATABASE_URL` when the password or branch changes.
- CI, Verify, browser tests and local commands still use `DATABASE_URL` only.
- This refines the 2026-11-15 ADR; the step's position and the `&&` chain are unchanged.
