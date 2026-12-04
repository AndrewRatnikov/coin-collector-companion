import { useCallback, useMemo, useState } from 'react';

/**
 * Page-level swap state for one surface (R9): which coins the user turned over to their other side.
 * Kept in React state only, never in the URL, storage or on the server. A coin that leaves the
 * list is dropped, so it starts unswapped when it comes back. Call it unconditionally, before any
 * early return, with the ids of the coins the surface shows.
 */
export interface CoinSwapState {
  isSwapped(coinId: string): boolean;
  toggle(coinId: string): void;
}

const EMPTY: ReadonlySet<string> = new Set();

/** The swapped ids still in `coinIds`; the same instance when nothing is dropped. */
export function retainSwapped(swapped: ReadonlySet<string>, coinIds: readonly string[]): ReadonlySet<string> {
  if (swapped.size === 0) return swapped;
  const present = new Set(coinIds);
  let dropped = false;
  for (const id of swapped) {
    if (!present.has(id)) {
      dropped = true;
      break;
    }
  }
  if (!dropped) return swapped;
  const next = new Set<string>();
  for (const id of swapped) {
    if (present.has(id)) next.add(id);
  }
  return next;
}

export function useCoinSwap(coinIds: readonly string[]): CoinSwapState {
  const [swapped, setSwapped] = useState<ReadonlySet<string>>(EMPTY);

  // Render-time "adjust state" (.claude/rules/web.md), not an effect: drop ids that left the list.
  const retained = retainSwapped(swapped, coinIds);
  if (retained !== swapped) setSwapped(retained);

  const toggle = useCallback((coinId: string) => {
    setSwapped((current) => {
      const next = new Set(current);
      if (next.has(coinId)) next.delete(coinId);
      else next.add(coinId);
      return next;
    });
  }, []);

  return useMemo(
    () => ({
      isSwapped: (coinId: string) => retained.has(coinId),
      toggle,
    }),
    [retained, toggle],
  );
}
