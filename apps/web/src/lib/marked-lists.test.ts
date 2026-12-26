/**
 * Tests for: lib/marked-lists, and the request time kept on saved copies
 * Contract source: runs/run_20261226_165951/plan.md § Approach 2 and 3; Interface Contract →
 *                   Module: marked-lists, Module changes (saved-lists.ts)
 * Covers criteria: #20, #21, #22, #23, #31 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapSlot, WantListResponse } from '@coin-collector/shared';
import { setStoredToken } from '@/lib/auth-token';
import { applyMarksToSetList, applyMarksToWantList, hiddenCoinIds } from '@/lib/marked-lists';
import type { OwnedMark } from '@/lib/pending-owned';
import {
  SAVED_LIST_FORMAT,
  markListOpened,
  readSetList,
  readWantList,
  savedMissingCoins,
  saveSetList,
  saveWantList,
  type SetListData,
} from '@/lib/saved-lists';

function coin(id: string): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: `Coin ${id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

const mark = (coinId: string, sentAt: number | null, heldBy: string | null = null): OwnedMark => ({
  coinId,
  label: coinId,
  markedAt: 1,
  heldBy,
  sentAt,
});

const WANTS: WantListResponse = {
  setCount: 2,
  missing: [
    { coin: coin('a'), sets: [] },
    { coin: coin('b'), sets: [] },
    { coin: coin('c'), sets: [] },
  ],
  upgrades: [{ coin: coin('u'), sets: [], grade: 'F', targetGrade: 'VF' }],
};

function slot(id: string, position: number, extra: Partial<GapSlot> = {}): GapSlot {
  return { id: `slot-${id}`, position, coin: coin(id), owned: false, grade: null, ...extra };
}

/** 40 coins, 25 owned; a saved copy holds the 15 missing slots and the upgrade, not the rest. */
function setList(): SetListData {
  return {
    name: 'Wheat',
    gaps: {
      setId: 'set-a',
      ownedCount: 25,
      totalCount: 40,
      completionPercent: 63,
      minGrade: 'VF',
      upgradeCount: 1,
      slots: [
        ...Array.from({ length: 15 }, (_, index) => slot(`m${index + 1}`, index)),
        slot('u', 20, { owned: true, grade: 'F', needsUpgrade: true }),
      ],
    },
  };
}

const slotIds = (list: SetListData) => list.gaps.slots.map((item) => item.coin.id);

describe('hiddenCoinIds', () => {
  it('hides every waiting mark, and sent marks only on copies requested at or before the send', () => {
    const marks = [mark('held', null, 'tab'), mark('waiting', null), mark('sent', 100)];

    expect([...hiddenCoinIds(marks, 99)].sort()).toEqual(['held', 'sent', 'waiting']);
    expect([...hiddenCoinIds(marks, 100)].sort()).toEqual(['held', 'sent', 'waiting']);
    expect([...hiddenCoinIds(marks, 101)].sort()).toEqual(['held', 'waiting']);
    expect([...hiddenCoinIds(marks, 0)].sort()).toEqual(['held', 'sent', 'waiting']);
    expect([...hiddenCoinIds([], 0)]).toEqual([]);
  });
});

describe('applyMarksToWantList', () => {
  it('removes hidden coins from missing only', () => {
    const result = applyMarksToWantList(WANTS, new Set(['b', 'u']));

    expect(result.missing.map((want) => want.coin.id)).toEqual(['a', 'c']);
    expect(result.setCount).toBe(2);
    expect(result.upgrades).toEqual(WANTS.upgrades);
    expect(WANTS.missing).toHaveLength(3);
  });

  it('returns the same object when nothing is hidden', () => {
    expect(applyMarksToWantList(WANTS, new Set())).toBe(WANTS);
    expect(applyMarksToWantList(WANTS, new Set(['elsewhere']))).toBe(WANTS);
  });
});

describe('applyMarksToSetList', () => {
  it('adds to the copy’s owned count instead of recounting slots', () => {
    const list = setList();

    const result = applyMarksToSetList(list, new Set(['m1']));

    expect(result.gaps.ownedCount).toBe(26);
    expect(result.gaps.completionPercent).toBe(65);
    expect(result.gaps.totalCount).toBe(40);
    expect(result.gaps.upgradeCount).toBe(1);
    expect(slotIds(result)).not.toContain('m1');
    expect(slotIds(result)).toHaveLength(15);
    expect(list.gaps.ownedCount).toBe(25);
    expect(list.gaps.slots).toHaveLength(16);
  });

  it('counts each removed coin and rounds the percent', () => {
    const result = applyMarksToSetList(setList(), new Set(['m1', 'm2', 'not-listed']));

    expect(result.gaps.ownedCount).toBe(27);
    expect(result.gaps.completionPercent).toBe(68);
  });

  it('leaves owned slots and slots that do not count alone', () => {
    const list = setList();
    list.gaps.slots.push(slot('nc', 30, { notCounted: true }));

    expect(applyMarksToSetList(list, new Set(['u', 'nc', 'not-listed']))).toBe(list);
  });

  it('does not put a marked coin under upgrades in a set with a minimum grade', () => {
    const result = applyMarksToSetList(setList(), new Set(['m1']));

    expect(result.gaps.slots.filter((item) => item.needsUpgrade).map((item) => item.coin.id)).toEqual(['u']);
  });
});

describe('saved copies keep when they were requested', () => {
  beforeEach(() => {
    localStorage.clear();
    const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
    setStoredToken(`h.${payload}.s`);
  });

  it('keeps format 2 and returns requestedAt, also after the list is opened', () => {
    saveWantList(WANTS, 2000, 1000);
    saveSetList('set-a', setList(), 4000, 3000);
    markListOpened(null);
    markListOpened('set-a');

    expect(SAVED_LIST_FORMAT).toBe(2);
    expect(readWantList()).toMatchObject({ savedAt: 2000, requestedAt: 1000 });
    expect(readSetList('set-a')).toMatchObject({ savedAt: 4000, requestedAt: 3000 });
  });

  it('reads 0 for a copy saved without it', () => {
    saveWantList(WANTS, 2000);

    expect(readWantList()?.requestedAt).toBe(0);
  });

  it('lists the coins each of the account’s copies shows as missing', () => {
    saveWantList(WANTS, 2000, 1000);
    saveSetList('set-a', setList(), 4000, 3000);

    const copies = savedMissingCoins('user-1').sort((a, b) => a.requestedAt - b.requestedAt);

    expect(copies.map((copy) => copy.requestedAt)).toEqual([1000, 3000]);
    expect([...(copies[0]?.coinIds ?? [])].sort()).toEqual(['a', 'b', 'c']);
    expect(copies[1]?.coinIds.has('m15')).toBe(true);
    expect(copies[1]?.coinIds.has('u')).toBe(false);
    expect(savedMissingCoins('user-2')).toEqual([]);
  });
});
