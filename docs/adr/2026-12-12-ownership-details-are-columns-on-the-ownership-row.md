# Copies, total price, currency and a private note are four columns on the existing ownership row

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_220243` (copies, total paid and a private note per owned coin; the brief `docs/design/2026-12-12_price-quantity-note.md`, rules R1, R4, R5, R28, is the user's decision)
- **Code:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261212230000_add_ownership_details/migration.sql`, `apps/api/src/collection/collection.service.ts`, `apps/api/src/collection/dto/ownership-details.validators.ts`, `packages/shared/src/index.ts`

## Context

Ownership is existence-based: a `(userId, coinId)` row means owned, no row means missing, and gap, count and want-list queries rely on that. Collectors want to record how many copies they hold, what they paid and a private note. The grade ADR ([2026-11-02-one-optional-adjectival-grade-per-ownership-row](2026-11-02-one-optional-adjectival-grade-per-ownership-row.md)) already kept per-copy records out of scope and said a count would not need a redesign.

## Decision

- `Ownership` gains `quantity Int @default(1)`, `pricePaid Decimal? @db.Decimal(12, 2)`, `currency String?` and `note String?`, in the additive migration `20261212230000_add_ownership_details`. Owned still means "a row exists".
- `pricePaid` is the total for all copies. It is set exactly when `currency` is set. This is enforced in the service and DTO validators, not by a CHECK constraint: a violated constraint would put the row, with the private note, into an error log.
- Limits live in `packages/shared`: `MAX_COPIES` 9999, `NOTE_MAX_LENGTH` 1000, `PRICE_PATTERN` (`0.00` to `99999999.99`, two decimals), `OWNERSHIP_CURRENCIES` (ten codes). `hasOwnershipDetails` and `cleanOwnershipNote` are there too, because the API reads import cells with the same rules the web form uses.
- Values are written by the single-coin `PATCH /collection/:coinId` (absent key keeps, `null` clears, quantity cannot be null) and by the import confirm. Bulk `PATCH /collection` never writes them. They are returned only to the owner.
- With several copies, the stored grade is the best copy's.
- In the shared response types the new fields are optional, and the web reads them through `ownershipValuesOf`, which fills the defaults (one copy, nothing else), because the web and the API deploy separately and a new web can briefly talk to an older API.

## Alternatives considered

- One row per copy with an `ownershipId`: redesigns what owned and missing mean just to hold a count.
- A separate details table: a second existence question for the same key.
- A CHECK constraint for the price and currency pair: see above, the failure would log the note.
- Required fields in the shared types: untrue while a new web talks to an older API.

## Consequences

Gap, count and want-list queries are unchanged. A record per copy (a grade, price or note for each) or per-set values would still need the `ownership_id` redesign. Until the new API is live, a save from the new web can look successful while only the grade is stored. `docs/system-design_v2.md` was updated in this run.
