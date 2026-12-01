import type { PublicSetOrigin, PublicSetSummary } from '@coin-collector/shared';
import type { Locale } from '@/lib/i18n/types';

// Pure helpers for the public sets page (/sets/public). Search, origin and sort run on the
// server; these cover the page size, debounce, origin label, pager maths and date.

export const PUBLIC_SETS_PAGE_SIZE = 20;

export const PUBLIC_SETS_SEARCH_DEBOUNCE_MS = 300;

export type PublicSetsFilter = 'all' | PublicSetOrigin;

export const PUBLIC_SETS_FILTERS: readonly PublicSetsFilter[] = ['all', 'checklist', 'collector', 'blank'];

/** checklist when clonedFromCanonicalId, else collector when clonedFromUserSetId, else blank. */
export function getPublicSetOrigin(
  set: Pick<PublicSetSummary, 'clonedFromCanonicalId' | 'clonedFromUserSetId'>,
): PublicSetOrigin {
  if (set.clonedFromCanonicalId) return 'checklist';
  if (set.clonedFromUserSetId) return 'collector';
  return 'blank';
}

/** At least 1 page, even when nothing matches. */
export function getPublicSetsTotalPages(total: number, limit: number): number {
  return Math.max(1, Math.ceil(total / limit));
}

/** 1-based range of the items on a page; { from: 0, to: 0 } for an empty page. */
export function getPublicSetsRange(
  page: number,
  limit: number,
  itemCount: number,
): { from: number; to: number } {
  if (itemCount <= 0) return { from: 0, to: 0 };
  const from = (page - 1) * limit + 1;
  return { from, to: from + itemCount - 1 };
}

/** A medium date in the locale, e.g. "Oct 1, 2026". */
export function formatPublicSetDate(value: Date | string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(value));
}
