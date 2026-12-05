/**
 * Tests for: useCoinSwap, retainSwapped (page-level swap state, R9)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Hook: use-coin-swap.ts
 * Covers criteria: #8 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { retainSwapped, useCoinSwap } from '@/lib/hooks/use-coin-swap';

describe('retainSwapped', () => {
  it('returns the same instance when nothing is dropped', () => {
    const swapped: ReadonlySet<string> = new Set(['a', 'b']);
    expect(retainSwapped(swapped, ['a', 'b', 'c'])).toBe(swapped);
  });

  it('returns the same instance for an empty set', () => {
    const swapped: ReadonlySet<string> = new Set();
    expect(retainSwapped(swapped, [])).toBe(swapped);
  });

  it('drops ids that are no longer in the list', () => {
    const next = retainSwapped(new Set(['a', 'b']), ['b', 'c']);
    expect([...next]).toEqual(['b']);
  });

  it('drops everything when the list is empty', () => {
    expect(retainSwapped(new Set(['a', 'b']), []).size).toBe(0);
  });

  it('does not change the input set', () => {
    const swapped = new Set(['a', 'b']);
    retainSwapped(swapped, ['b']);
    expect([...swapped]).toEqual(['a', 'b']);
  });
});

describe('useCoinSwap', () => {
  it('starts with no coin swapped', () => {
    const { result } = renderHook(() => useCoinSwap(['a', 'b']));
    expect(result.current.isSwapped('a')).toBe(false);
    expect(result.current.isSwapped('b')).toBe(false);
  });

  it('toggle swaps one coin and leaves the others alone', () => {
    const { result } = renderHook(() => useCoinSwap(['a', 'b', 'c']));

    act(() => result.current.toggle('b'));

    expect(result.current.isSwapped('b')).toBe(true);
    expect(result.current.isSwapped('a')).toBe(false);
    expect(result.current.isSwapped('c')).toBe(false);
  });

  it('toggling twice swaps back', () => {
    const { result } = renderHook(() => useCoinSwap(['a']));

    act(() => result.current.toggle('a'));
    expect(result.current.isSwapped('a')).toBe(true);
    act(() => result.current.toggle('a'));
    expect(result.current.isSwapped('a')).toBe(false);
  });

  it('keeps a swap when the same coins are passed again (refetch, new array)', () => {
    const { result, rerender } = renderHook(({ ids }) => useCoinSwap(ids), { initialProps: { ids: ['a', 'b'] } });
    act(() => result.current.toggle('a'));

    rerender({ ids: ['a', 'b'] });
    expect(result.current.isSwapped('a')).toBe(true);
  });

  it('keeps a swap when the coin is still in a shorter, reordered list', () => {
    const { result, rerender } = renderHook(({ ids }) => useCoinSwap(ids), { initialProps: { ids: ['a', 'b', 'c'] } });
    act(() => result.current.toggle('b'));

    rerender({ ids: ['c', 'b'] });
    expect(result.current.isSwapped('b')).toBe(true);
  });

  it('resets a coin that leaves the list, so it starts unswapped when it comes back', () => {
    const { result, rerender } = renderHook(({ ids }) => useCoinSwap(ids), { initialProps: { ids: ['a', 'b'] } });
    act(() => result.current.toggle('a'));
    act(() => result.current.toggle('b'));

    rerender({ ids: ['b'] });
    expect(result.current.isSwapped('b')).toBe(true);

    rerender({ ids: ['a', 'b'] });
    expect(result.current.isSwapped('a')).toBe(false);
    expect(result.current.isSwapped('b')).toBe(true);
  });

  it('resets everything when the list becomes empty (for example while loading)', () => {
    const { result, rerender } = renderHook(({ ids }) => useCoinSwap(ids), { initialProps: { ids: ['a'] } });
    act(() => result.current.toggle('a'));

    rerender({ ids: [] });
    rerender({ ids: ['a'] });
    expect(result.current.isSwapped('a')).toBe(false);
  });

  it('does not share state between two hook instances (separate surfaces)', () => {
    const first = renderHook(() => useCoinSwap(['a']));
    const second = renderHook(() => useCoinSwap(['a']));

    act(() => first.result.current.toggle('a'));

    expect(first.result.current.isSwapped('a')).toBe(true);
    expect(second.result.current.isSwapped('a')).toBe(false);
  });

  it('never stores the swap in the URL or in browser storage (R9)', () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    const before = window.location.href;
    const { result } = renderHook(() => useCoinSwap(['a']));

    act(() => result.current.toggle('a'));

    expect(window.location.href).toBe(before);
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('is lost on unmount, so a remount starts unswapped', () => {
    const first = renderHook(() => useCoinSwap(['a']));
    act(() => first.result.current.toggle('a'));
    first.unmount();

    const second = renderHook(() => useCoinSwap(['a']));
    expect(second.result.current.isSwapped('a')).toBe(false);
  });
});
