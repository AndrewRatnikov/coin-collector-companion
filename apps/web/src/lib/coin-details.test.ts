/**
 * Tests for: lib/coin-details (defaults, restore patch, form draft logic)
 * Contract source: plan.md § Interface Contract → Web lib: coin details
 * Covers criteria: #12, #13, #14, #16 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import type { OwnershipValues } from '@coin-collector/shared';
import {
  DEFAULT_OWNERSHIP_VALUES,
  draftPatch,
  initialDraft,
  isDraftDirty,
  ownershipValuesOf,
  restorePatch,
  validateDraft,
  type DetailsDraft,
} from '@/lib/coin-details';

const EMPTY: OwnershipValues = { grade: null, quantity: 1, pricePaid: null, currency: null, note: null };
const FULL: OwnershipValues = {
  grade: 'VF',
  quantity: 3,
  pricePaid: '1450.00',
  currency: 'EUR',
  note: 'bought at a fair',
};

function draft(over: Partial<DetailsDraft> = {}): DetailsDraft {
  return { grade: null, copies: '1', amount: '', currency: 'USD', note: '', ...over };
}

describe('DEFAULT_OWNERSHIP_VALUES', () => {
  it('is no grade, one copy, nothing else', () => {
    expect(DEFAULT_OWNERSHIP_VALUES).toEqual(EMPTY);
  });
});

describe('ownershipValuesOf', () => {
  it('fills missing keys with the defaults', () => {
    expect(ownershipValuesOf({})).toEqual(EMPTY);
    expect(ownershipValuesOf({ quantity: 4 })).toEqual({ ...EMPTY, quantity: 4 });
  });

  it('keeps given values and drops extra keys', () => {
    const out = ownershipValuesOf({ ...FULL, coinId: 'x', ownedAt: new Date() } as Partial<OwnershipValues>);
    expect(out).toEqual(FULL);
    expect(Object.keys(out).sort()).toEqual(['currency', 'grade', 'note', 'pricePaid', 'quantity']);
  });
});

describe('restorePatch', () => {
  it('is null when everything is the default', () => {
    expect(restorePatch(EMPTY)).toBeNull();
    expect(restorePatch({})).toBeNull();
  });

  it('includes only non-default values, a price always with its currency', () => {
    expect(restorePatch(FULL)).toEqual({
      grade: 'VF',
      quantity: 3,
      pricePaid: '1450.00',
      currency: 'EUR',
      note: 'bought at a fair',
    });
    expect(restorePatch({ quantity: 2 })).toEqual({ quantity: 2 });
    expect(restorePatch({ grade: 'F' })).toEqual({ grade: 'F' });
    expect(restorePatch({ pricePaid: '0.00', currency: 'USD' })).toEqual({ pricePaid: '0.00', currency: 'USD' });
  });
});

describe('initialDraft', () => {
  it('shows the stored values formatted for the locale', () => {
    expect(initialDraft(FULL, 'en', 'USD')).toEqual({
      grade: 'VF',
      copies: '3',
      amount: '1,450.00',
      currency: 'EUR',
      note: 'bought at a fair',
    });
    expect(initialDraft(FULL, 'es', 'USD').amount).toBe('1450,00');
  });

  it('uses the fallback currency and an empty amount for a coin without a price', () => {
    expect(initialDraft(EMPTY, 'en', 'GBP')).toEqual({
      grade: null,
      copies: '1',
      amount: '',
      currency: 'GBP',
      note: '',
    });
  });
});

describe('validateDraft', () => {
  it('has no errors for a valid draft', () => {
    expect(validateDraft(draft({ copies: '9999', amount: '1,450.50', note: 'ok' }))).toEqual({});
    expect(validateDraft(draft({ amount: '' }))).toEqual({});
  });

  it('flags copies outside 1 to 9999 or empty', () => {
    expect(validateDraft(draft({ copies: '0' })).copies).toBe('coinDetail.errorCopies');
    expect(validateDraft(draft({ copies: '10000' })).copies).toBe('coinDetail.errorCopies');
    expect(validateDraft(draft({ copies: '' })).copies).toBe('coinDetail.errorCopies');
    expect(validateDraft(draft({ copies: '5' })).copies).toBeUndefined();
  });

  it('flags an unreadable amount and a too large one differently', () => {
    expect(validateDraft(draft({ amount: '12,3456' })).amount).toBe('coinDetail.errorPrice');
    expect(validateDraft(draft({ amount: '100000000' })).amount).toBe('coinDetail.errorPriceMax');
  });

  it('flags a note over 1000 characters after clean-up, never before', () => {
    expect(validateDraft(draft({ note: 'x'.repeat(1001) })).note).toBe('coinDetail.errorNote');
    expect(validateDraft(draft({ note: 'x'.repeat(1000) })).note).toBeUndefined();
    expect(validateDraft(draft({ note: `  ${'x'.repeat(1000)}  ` })).note).toBeUndefined();
  });
});

describe('draftPatch', () => {
  it('is null when nothing changed', () => {
    expect(draftPatch(initialDraft(FULL, 'en', 'USD'), FULL)).toBeNull();
    expect(draftPatch(initialDraft(EMPTY, 'en', 'USD'), EMPTY)).toBeNull();
  });

  it('carries only the changed fields', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(draftPatch({ ...base, copies: '4' }, FULL)).toEqual({ quantity: 4 });
    expect(draftPatch({ ...base, grade: 'XF' }, FULL)).toEqual({ grade: 'XF' });
    expect(draftPatch({ ...base, grade: null }, FULL)).toEqual({ grade: null });
    expect(draftPatch({ ...base, note: 'new' }, FULL)).toEqual({ note: 'new' });
  });

  it('clears the note when emptied, comparing after clean-up', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(draftPatch({ ...base, note: '  \r\n ' }, FULL)).toEqual({ note: null });
    expect(draftPatch({ ...base, note: '  bought at a fair \r\n' }, FULL)).toBeNull();
  });

  it('sends a new price with its currency on a coin without one', () => {
    expect(draftPatch(draft({ amount: '1,450', currency: 'EUR' }), EMPTY)).toEqual({
      pricePaid: '1450.00',
      currency: 'EUR',
    });
  });

  it('sends only the price when only the amount changed', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(draftPatch({ ...base, amount: '1,500.00' }, FULL)).toEqual({ pricePaid: '1500.00' });
  });

  it('sends only the currency when only the currency changed on a priced coin', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(draftPatch({ ...base, currency: 'GBP' }, FULL)).toEqual({ currency: 'GBP' });
  });

  it('sends nothing for a changed currency without an amount', () => {
    expect(draftPatch(draft({ currency: 'EUR' }), EMPTY)).toBeNull();
  });

  it('clears the price with a cleared amount', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(draftPatch({ ...base, amount: '' }, FULL)).toEqual({ pricePaid: null });
  });
});

describe('isDraftDirty', () => {
  it('is false for an unchanged draft and true after a change', () => {
    const base = initialDraft(FULL, 'en', 'USD');
    expect(isDraftDirty(base, FULL)).toBe(false);
    expect(isDraftDirty({ ...base, copies: '2' }, FULL)).toBe(true);
  });

  it('is true when the draft has an error, even with no patch', () => {
    expect(isDraftDirty(draft({ copies: '0' }), EMPTY)).toBe(true);
  });

  it('is false for a currency-only change without an amount', () => {
    expect(isDraftDirty(draft({ currency: 'EUR' }), EMPTY)).toBe(false);
  });
});
