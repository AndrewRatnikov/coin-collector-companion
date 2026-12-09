# Set sync backlog: pull new coins from the set you copied

Planned 2026-12-07. Phases 1–2 shipped 2026-12-07; the production manual pass (3.2) done 2026-12-09. Complete.

## Why

- A clone is a one-time snapshot (`SetsService.create` copies the source's `CanonicalSetCoin` / `UserSetCoin` rows once). Nothing reads `clonedFromCanonicalId` / `clonedFromUserSetId` afterward.
- Checklists grow: `seed:canonical` only adds coins and updates positions, it never removes them. On 2026-12-07 the "We Are Strong. We Are Together" template v2 added Lviv, Ternopil and Chernivtsi, and copies made from v1 never got them. With yearly series (Semiquincentennial, Ukrainian oblast coins) this will keep happening.
- The only workarounds today are adding each coin by hand (which means knowing what changed) or re-cloning (which loses the set's name, minimum grade and any coins added or removed by hand).

## Decisions

1. **Review, never automatic.** The copy shows "N new coins in *Source name*", and the owner adds them, all or one by one. The PRD says a clone is the starting point to customize (Requirements 11 and 18), so a sync must never change a set without the owner's say.
2. **Add-only.** A coin removed from the source stays in the copy. Canonical sources never lose coins (the seed script doesn't delete), and with a user-set source the copy's owner may still want it.
3. **A coin the owner removed is not offered again.** A new table records "not in this set" choices: `UserSetDismissedCoin (userSetId, coinId, dismissedAt)`, primary key `(userSetId, coinId)`, cascade on set delete. Without it, every coin the owner removed on purpose would come back as "new".
   - `PATCH /sets/:id/coins` writes a dismissal row for each removed coin when the set has a source, and deletes the dismissal row for each added coin.
   - Coins removed before this ships have no row, so they are offered once. The owner dismisses them, and they don't come back. This is accepted: no backfill.
4. **"New" means in the source, not in the copy, and not dismissed.** It is computed with an anti-join on each request, the same way gaps are computed. No stored flag and no "last synced" timestamp. This works the same for canonical and user-set sources, and catches coins added at any time.
5. **New coins go at the end** (`max(position) + 1`, in the source's order), like every other add (CLAUDE.md scope rule: no reordering).
6. **No source, no sync.** When the source was deleted (the FK is now null), the set has no source and the panel isn't shown.
7. **Coin visibility follows the catalog rules.** Use `CATALOG_COIN_SELECT` for coins in the response. Offer only approved coins, plus pending coins that the requesting user submitted. Another user's pending submission in their public set is never offered.
8. **PRD change first.** Add Requirement 11a to `docs/prd_v2.md`: "A set cloned from a canonical or public set shows coins added to its source since the clone, and the owner can add or dismiss them. Nothing changes without the owner's action." Also add the new endpoints to system-design_v2 §3 and the table to §4.1.

---

## Phase 1: API

- [x] 1.1 PRD Requirement 11a and system-design §3 / §4.1 updates (Decision 8).
- [x] 1.2 Schema: add `UserSetDismissedCoin` (relations to `UserSet` with `onDelete: Cascade` and to `Coin`). Write the migration with `prisma migrate diff` (non-interactive path in CLAUDE.md). It only adds a table, so it is safe to deploy before the code that uses it.
- [x] 1.3 `packages/shared`: add contract types:
  - `SetSourceUpdates = { source: { type: 'canonical' | 'user'; id: string; name: string } | null; coins: CatalogCoin[] }`
  - `ApplySetSourceUpdatesRequest = { add?: string[]; dismiss?: string[] }`
- [x] 1.4 `GET /sets/:id/source-updates` (owner only, via `getOwnedSetOrThrow`). Returns the source and its new coins (Decisions 4, 6, 7) in source position order.
- [x] 1.5 `PATCH /sets/:id/source-updates` with `{ add?, dismiss? }` (DTO with `class-validator`: UUID arrays, at least one non-empty). Every id must be in the current new-coins list, otherwise 400, so this can't be used to add arbitrary coins. `add` appends (Decision 5) and `dismiss` inserts dismissal rows, in one transaction. Returns the updated `SetSourceUpdates`.
- [x] 1.6 `patchCoins`: write and clear dismissal rows (Decision 3).
- [x] 1.7 Unit tests in `sets.service.spec.ts`: a coin added to the canonical source is offered; a coin removed by the owner is not; a dismissed coin is not; a re-added coin clears its dismissal; a deleted source returns `source: null`; another user's pending coin is not offered; ids outside the list get 400; positions append in source order. Plus an e2e test: clone, seed a new coin into the canonical set, then GET, PATCH add, and GET returns empty.

## Phase 2: Web

- [x] 2.1 `apps/web/src/app/sets/[id]/page.tsx`: for a set with a source, fetch `source-updates` after the set loads. When `coins.length > 0`, show a panel above the coin list: "3 new coins in *We Are Strong. We Are Together*" with **Add all** and **Review**. Never block the page on this request. If it fails, hide the panel.
- [x] 2.2 Review list: one row per coin (thumbnail, name, year/mint) with **Add** and **Not for this set**. After adding, refresh the set's coins and gaps so completion % updates.
- [x] 2.3 i18n: keys in `locales/en/sets.ts` and `locales/es/sets.ts` (plural forms for the count).
- [x] 2.4 Analytics: add `set_source_updates_applied` (`{ added, dismissed, sourceType }`) to the event union in `lib/analytics.ts`.
- [x] 2.5 Tests: the panel is shown only with new coins; Add all, Add and Not for this set call the API and update the list; failure hides the panel; ES strings.

## Phase 3: Ship

- [x] 3.1 CI green (lint, typecheck, builds, unit, migrations, e2e).
- [x] 3.2 Manual pass on production: with a throwaway account, clone "We Are Strong. We Are Together", remove one coin, then confirm the copy offers only coins the account didn't remove. Delete the account afterward. Done 2026-12-09 by Andrew: everything worked as described.
- [x] 3.3 `docs/history.md` entry; update CLAUDE.md "Built" list.

## Not doing

- Automatic sync, or sync on a schedule.
- Removing coins from a copy when its source drops them.
- Notifications or emails about source changes.
- Copying the source's renames, descriptions or reordering.
