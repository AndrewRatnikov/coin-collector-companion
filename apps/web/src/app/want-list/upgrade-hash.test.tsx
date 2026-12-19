/**
 * Tests for: WantListPage, scroll to and focus on the "Upgrade wanted" heading from the URL hash
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Page: /want-list (MODIFY)
 * Covers criteria: #16 (from prd.md; R33)
 *
 * The heading has an id but no testid in the contract, so it is found by its id
 * (want-list-heading-upgrade), which the contract spells out in the link target.
 * jsdom has no scrollIntoView, so the test installs a spy on the prototype.
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import WantListPage from '@/app/want-list/page';
import { useWantList } from '@/lib/hooks/use-user-sets';
import { setStoredToken } from '@/lib/auth-token';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useWantList: vi.fn(),
}));

const useWantListMock = vi.mocked(useWantList);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, refetch: vi.fn(), ...overrides } as never;
}

const COIN = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1920,
  mintMark: 'D',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};
const SET_A = { id: 'set-a', name: 'Wheat Cents' };

const WITH_UPGRADES = {
  setCount: 1,
  missing: [],
  upgrades: [{ coin: COIN, sets: [SET_A], grade: 'F', targetGrade: 'VF' }],
};
const WITHOUT_UPGRADES = { setCount: 1, missing: [{ coin: COIN, sets: [SET_A] }], upgrades: [] };

const scrollSpy = vi.fn();

function upgradeHeading(): HTMLElement | null {
  return document.getElementById('want-list-heading-upgrade');
}

beforeEach(() => {
  localStorage.clear();
  setStoredToken('t');
  scrollSpy.mockReset();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: scrollSpy,
  });
  useWantListMock.mockReset();
  useWantListMock.mockReturnValue(queryResult({ data: WITH_UPGRADES }));
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

describe('Want list: #want-list-heading-upgrade', () => {
  it('makes the heading focusable by script only', async () => {
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(upgradeHeading()).toHaveAttribute('tabindex', '-1');
  });

  it('scrolls the heading to the top and moves focus to it', async () => {
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollSpy.mock.contexts[0]).toBe(upgradeHeading());
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(upgradeHeading());
  });

  it('scrolls before it focuses', async () => {
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    const order: string[] = [];
    scrollSpy.mockImplementation(() => order.push('scroll'));
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {
      order.push('focus');
    });
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(order).toEqual(['scroll', 'focus']);
  });

  it('waits for the heading: nothing happens while the data is loading, then it runs once', async () => {
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    useWantListMock.mockReturnValue(queryResult({ isLoading: true }));
    const { rerender } = render(<WantListPage />);
    await screen.findByTestId('want-list-page');
    expect(scrollSpy).not.toHaveBeenCalled();

    useWantListMock.mockReturnValue(queryResult({ data: WITH_UPGRADES }));
    rerender(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  it('runs once per mount, not again on a re-render', async () => {
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    const { rerender } = render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    useWantListMock.mockReturnValue(queryResult({ data: { ...WITH_UPGRADES } }));
    rerender(<WantListPage />);

    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });

  it('does nothing for any other hash', async () => {
    window.history.replaceState({}, '', '/want-list#something-else');
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(scrollSpy).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(upgradeHeading());
  });

  it('does nothing without a hash', async () => {
    window.history.replaceState({}, '', '/want-list');
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it('does nothing when there are no upgrades, so no heading', async () => {
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    useWantListMock.mockReturnValue(queryResult({ data: WITHOUT_UPGRADES }));
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-missing');

    expect(upgradeHeading()).toBeNull();
    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it('does not throw when scrollIntoView is missing (jsdom)', async () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    window.history.replaceState({}, '', '/want-list#want-list-heading-upgrade');
    render(<WantListPage />);
    await screen.findByTestId('want-list-section-upgrade');

    expect(document.activeElement).toBe(upgradeHeading());
  });
});
