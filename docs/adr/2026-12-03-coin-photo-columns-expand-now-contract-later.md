# The two-sided coins migration only adds columns; the old single-photo columns stay, hidden, until a follow-up run drops them

- **Status:** Accepted
- **Date:** 2026-12-03
- **Source:** orchestrator run `run_20261203_215929` (two-sided coins, `docs/design/2026-12-03_two-sided-coins.md`; the user chose "B: expand/contract, drop later" in answers-architect.md)
- **Code:** `apps/api/prisma/migrations/20261203230000_add_coin_sides/migration.sql`, `apps/api/prisma/schema.prisma`, `apps/api/src/prisma/prisma.service.ts`
- **Supersedes:** `docs/design/2026-12-03_two-sided-coins.md` (R6 and "Scope outside the web app": replace the old Prisma `Coin` fields), for the database only

## Context

Coins had one photo (`imageUrl`, `imageSource`, `imageLicense`). The design replaces it with per-side and combined photos. Render runs `prisma migrate deploy` in the build while the previous API is still serving, and that API selects the old columns on every coin read. A migration that dropped them would make coin reads fail from the migration until the new build is live, or longer if a later build step fails. CLAUDE.md "Database safety" and [2026-11-15-render-build-applies-migrations](2026-11-15-render-build-applies-migrations.md) require expand/contract for destructive changes.

## Decision

The one migration in this run is expand only: it adds the new columns and enums and copies the existing photos (see the two ADRs below). `imageUrl`, `imageSource` and `imageLicense` stay in the table, marked `/// Deprecated` in `schema.prisma`. `PrismaService` passes `omit: { coin: DEPRECATED_COIN_COLUMNS }` to `PrismaClient`, so no Prisma read returns them, including `include: { coin: true }`. The API responses, shared types, catalog import and web code no longer have the old fields. A separate later run drops the three columns, the omit, `DEPRECATED_COIN_COLUMNS` and the `coin_image_side` function.

## Alternatives considered

- One destructive migration (add, copy, drop), as the PRD first asked. Lost: the 500 window on coin reads during deploy described above.
- Ship the drop migration in this run but hold it back. Lost: `migrate deploy` applies every migration file in the folder, so one cannot be held back.

## Consequences

- Nothing goes down on deploy, and the old API keeps working against the new schema.
- The old columns are dead weight until the contract run; that run is a required follow-up.
- The omit is not in the types: `PrismaService` still extends `PrismaClient` without type arguments (deviation, slice 1), so Prisma result types still list the deprecated keys. Nothing reads them.

## Update (2026-12-25)

The contract step is done: migration `20261225180000_drop_old_coin_photo_columns` drops the three old columns and `coin_image_side`, and `DEPRECATED_COIN_COLUMNS` and the `omit` are gone from `PrismaService`.
