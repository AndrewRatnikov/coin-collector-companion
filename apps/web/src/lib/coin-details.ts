import {
  MAX_COPIES,
  NOTE_MAX_LENGTH,
  cleanOwnershipNote,
  parseAmount,
  type CoinGrade,
  type OwnershipCurrency,
  type OwnershipPatch,
  type OwnershipValues,
} from '@coin-collector/shared';
import type { MessageKey } from '@/lib/i18n/locales/en';
import type { Locale } from '@/lib/i18n/types';
import { formatAmountInput } from '@/lib/money';

// Ownership values with their defaults, the patch that restores removed values, and the
// "Your coin" form's draft logic. Web code reads quantity, price, currency and note only through
// ownershipValuesOf: an older API may not send them (decision D2).

export const DEFAULT_OWNERSHIP_VALUES: OwnershipValues = {
  grade: null,
  quantity: 1,
  pricePaid: null,
  currency: null,
  note: null,
};

/** Missing keys get the defaults; extra keys (coinId, ownedAt, coin, …) are dropped. */
export function ownershipValuesOf(source: Partial<OwnershipValues>): OwnershipValues {
  return {
    grade: source.grade ?? DEFAULT_OWNERSHIP_VALUES.grade,
    quantity: source.quantity ?? DEFAULT_OWNERSHIP_VALUES.quantity,
    pricePaid: source.pricePaid ?? DEFAULT_OWNERSHIP_VALUES.pricePaid,
    currency: source.currency ?? DEFAULT_OWNERSHIP_VALUES.currency,
    note: source.note ?? DEFAULT_OWNERSHIP_VALUES.note,
  };
}

/** Only the non-default values (a price always with its currency); null when there are none. */
export function restorePatch(values: Partial<OwnershipValues>): OwnershipPatch | null {
  const { grade, quantity, pricePaid, currency, note } = ownershipValuesOf(values);
  const patch: OwnershipPatch = {};
  if (grade !== null) patch.grade = grade;
  if (quantity !== DEFAULT_OWNERSHIP_VALUES.quantity) patch.quantity = quantity;
  if (pricePaid !== null && currency !== null) {
    patch.pricePaid = pricePaid;
    patch.currency = currency;
  }
  if (note !== null) patch.note = note;
  return Object.keys(patch).length > 0 ? patch : null;
}

export interface DetailsDraft {
  grade: CoinGrade | null;
  copies: string;
  amount: string;
  currency: OwnershipCurrency;
  note: string;
}

export interface DetailsErrors {
  copies?: MessageKey;
  amount?: MessageKey;
  note?: MessageKey;
}

/** The form's starting values: the stored ones, the amount formatted for the page language. */
export function initialDraft(
  values: OwnershipValues,
  locale: Locale,
  fallbackCurrency: OwnershipCurrency,
): DetailsDraft {
  return {
    grade: values.grade,
    copies: String(values.quantity),
    amount: values.pricePaid === null ? '' : formatAmountInput(values.pricePaid, locale),
    currency: values.pricePaid !== null && values.currency !== null ? values.currency : fallbackCurrency,
    note: values.note ?? '',
  };
}

function parseCopies(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const count = Number(trimmed);
  return count >= 1 && count <= MAX_COPIES ? count : null;
}

export function validateDraft(draft: DetailsDraft): DetailsErrors {
  const errors: DetailsErrors = {};
  if (parseCopies(draft.copies) === null) errors.copies = 'coinDetail.errorCopies';
  // An empty amount is valid: it clears the price.
  if (draft.amount.trim() !== '') {
    const amount = parseAmount(draft.amount);
    if (amount.kind === 'invalid') errors.amount = 'coinDetail.errorPrice';
    else if (amount.kind === 'tooLarge') errors.amount = 'coinDetail.errorPriceMax';
  }
  if (cleanOwnershipNote(draft.note).length > NOTE_MAX_LENGTH) errors.note = 'coinDetail.errorNote';
  return errors;
}

/** Only the changed fields; null when nothing changed. Call it with a valid draft. */
export function draftPatch(draft: DetailsDraft, stored: OwnershipValues): OwnershipPatch | null {
  const patch: OwnershipPatch = {};

  if (draft.grade !== stored.grade) patch.grade = draft.grade;

  const copies = parseCopies(draft.copies);
  if (copies !== null && copies !== stored.quantity) patch.quantity = copies;

  if (draft.amount.trim() === '') {
    // A changed currency without an amount sends nothing.
    if (stored.pricePaid !== null) patch.pricePaid = null;
  } else {
    const amount = parseAmount(draft.amount);
    if (amount.kind === 'amount') {
      if (stored.pricePaid === null || stored.currency === null) {
        patch.pricePaid = amount.value;
        patch.currency = draft.currency;
      } else {
        if (amount.value !== stored.pricePaid) patch.pricePaid = amount.value;
        if (draft.currency !== stored.currency) patch.currency = draft.currency;
      }
    }
  }

  const note = cleanOwnershipNote(draft.note);
  const noteValue = note === '' ? null : note;
  if (noteValue !== stored.note) patch.note = noteValue;

  return Object.keys(patch).length > 0 ? patch : null;
}

/** True when the draft has an error, or would change something. */
export function isDraftDirty(draft: DetailsDraft, stored: OwnershipValues): boolean {
  return Object.keys(validateDraft(draft)).length > 0 || draftPatch(draft, stored) !== null;
}
