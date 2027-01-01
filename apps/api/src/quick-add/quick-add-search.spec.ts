/**
 * Tests for: quick-add-search (result ordering) and the shared mint mark order
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract (API: pure search helpers; Shared)
 *                   runs/run_20270101_162136/plan.md § Interface Contract → quick-add-search.ts (MODIFY)
 * Covers criteria: #10
 *
 * run_20270101_162136: folding, parsing, matchesNothing and mintMarksFor moved to
 * ../catalog/coin-search.ts, and their cases moved to coin-search.spec.ts. The in-memory matcher
 * coinMatchesWords is gone.
 *
 * CONTRACT_GAP: none.
 */

import { MINT_MARK_ORDER, coinTypeKey, compareMintMarks } from '@coin-collector/shared';
import { compareQuickAddCoins } from './quick-add-search';

type SortCoin = Parameters<typeof compareQuickAddCoins>[0];

function coin(over: Partial<SortCoin> = {}): SortCoin {
  return {
    id: 'a',
    country: 'USA',
    denomination: 'Dollar',
    name: 'Morgan Dollar',
    year: 1921,
    mintMark: '',
    variety: '',
    ...over,
  };
}

function ordered(coins: SortCoin[], recent: string[] = []): string[] {
  return [...coins].sort((a, b) => compareQuickAddCoins(a, b, recent)).map((c) => c.id);
}

describe('mint mark order (shared)', () => {
  it('is none, P, D, S, O, CC, W, then other marks A to Z', () => {
    expect(MINT_MARK_ORDER).toEqual(['', 'P', 'D', 'S', 'O', 'CC', 'W']);
    expect(['M', 'W', 'S', '', 'A', 'CC', 'P', 'O', 'D'].sort(compareMintMarks)).toEqual([
      '',
      'P',
      'D',
      'S',
      'O',
      'CC',
      'W',
      'A',
      'M',
    ]);
  });
});

describe('compareQuickAddCoins', () => {
  it('orders by name, then year, then mint mark order, then variety with none first', () => {
    const coins = [
      coin({ id: 'peace', name: 'Peace Dollar', year: 1900 }),
      coin({ id: 'm1922', year: 1922 }),
      coin({ id: 'm1921s', mintMark: 'S' }),
      coin({ id: 'm1921d-b', mintMark: 'D', variety: 'B' }),
      coin({ id: 'm1921d', mintMark: 'D' }),
      coin({ id: 'm1921', mintMark: '' }),
    ];
    expect(ordered(coins)).toEqual(['m1921', 'm1921d', 'm1921d-b', 'm1921s', 'm1922', 'peace']);
  });

  it('puts recent types first, in the order of the recent list', () => {
    const coins = [
      coin({ id: 'buffalo', name: 'Buffalo Nickel', denomination: 'Nickel' }),
      coin({ id: 'morgan' }),
      coin({ id: 'peace', name: 'Peace Dollar' }),
    ];
    const peace = coinTypeKey({ country: 'USA', denomination: 'Dollar', name: 'Peace Dollar' });
    const morgan = coinTypeKey({ country: 'USA', denomination: 'Dollar', name: 'Morgan Dollar' });

    expect(ordered(coins)).toEqual(['buffalo', 'morgan', 'peace']);
    expect(ordered(coins, [peace, morgan])).toEqual(['peace', 'morgan', 'buffalo']);
    expect(ordered(coins, [morgan])).toEqual(['morgan', 'buffalo', 'peace']);
  });

  it('falls back to country, denomination and id for otherwise equal coins', () => {
    expect(ordered([coin({ id: 'b' }), coin({ id: 'a' })])).toEqual(['a', 'b']);
    expect(ordered([coin({ id: 'a', country: 'Zed' }), coin({ id: 'b', country: 'Aaa' })])).toEqual(['b', 'a']);
  });
});
