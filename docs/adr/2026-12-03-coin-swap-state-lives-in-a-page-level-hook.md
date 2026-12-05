# Which coins are turned over is page-level state from `useCoinSwap`, passed to cards as props and never stored

- **Status:** Accepted
- **Date:** 2026-12-03
- **Source:** orchestrator run `run_20261203_215929` (two-sided coins, `docs/design/2026-12-03_two-sided-coins.md`; R9 and PRD criterion 8)
- **Code:** `apps/web/src/lib/hooks/use-coin-swap.ts`, `apps/web/src/components/ui/coin-pair.tsx`, `apps/web/src/components/catalog/coin-plate.tsx`, `apps/web/src/components/landing/gap-demo.tsx`

## Context

A coin card or the coin page plate shows one side and can be swapped to the other. The choice must survive refetches, filter toggles, select mode and the album/list switch.

## Decision

Each surface (set editor, collection page, landing gap demo, coin plate) calls `useCoinSwap(coinIds)` unconditionally, before any early return, and passes `isSwapped` and `onSwap` down as props. The state is React state only: never in the URL, storage or on the server. Ids that leave `coinIds` are dropped, so a coin that returns starts unswapped. `CoinCard` falls back to its own state only when used standalone.

## Alternatives considered

- A React context provider. Lost: `components/set-page/` must stay prop-only ([2026-11-10-set-page-sections-are-prop-only-components](2026-11-10-set-page-sections-are-prop-only-components.md)).
- State inside `CoinCard`. Lost: it is lost on view switch and unmount.

## Consequences

- Swap survives everything except leaving the page or the list.
- Each new surface must call the hook, and call it before early returns (the set editor's derived values were moved above its early returns for this).
