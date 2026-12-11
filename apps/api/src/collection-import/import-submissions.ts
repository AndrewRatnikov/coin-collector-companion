import type { CoinStatus, ImportConfirmSubmission } from '@coin-collector/shared';

// Pure helpers for the confirm's submissions: collapsing by natural key and deciding, from the
// coins that already have that key, whether to reuse one, skip the row or create a pending coin.
// No I/O: the service loads the existing coins and passes them in.

export interface ExistingKeyCoin {
  id: string;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  status: CoinStatus;
  submittedByUserId: string | null;
}

export type SubmissionResolution =
  | { kind: 'reuse'; coinId: string; status: 'approved' | 'pending' }
  | { kind: 'skip' }
  | { kind: 'create' };

type KeyFields = Pick<
  ImportConfirmSubmission,
  'country' | 'denomination' | 'year' | 'mintMark' | 'variety'
>;

// Natural key as the lookup compares it: country and denomination case-insensitive, the rest exact.
export function submissionKey(s: KeyFields): string {
  return [
    s.country.toLowerCase(),
    s.denomination.toLowerCase(),
    String(s.year),
    s.mintMark,
    s.variety,
  ].join('\u0000');
}

// One submission per key: the lowest line wins (with its grade). Returned in line order.
export function collapseSubmissions(
  subs: readonly ImportConfirmSubmission[],
): ImportConfirmSubmission[] {
  const seen = new Set<string>();
  const kept: ImportConfirmSubmission[] = [];
  for (const sub of [...subs].sort((a, b) => a.line - b.line)) {
    const key = submissionKey(sub);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(sub);
  }
  return kept;
}

// Approved coin with the key → reuse it; else the caller's own pending coin → reuse it; else any
// other coin with the key (someone else's pending, any rejected) → skip; no coin → create.
export function resolveSubmission(
  sub: ImportConfirmSubmission,
  existing: readonly ExistingKeyCoin[],
  userId: string,
): SubmissionResolution {
  const key = submissionKey(sub);
  const same = existing.filter((coin) => submissionKey(coin) === key);
  if (same.length === 0) return { kind: 'create' };

  const approved = same.find((coin) => coin.status === 'approved');
  if (approved !== undefined) return { kind: 'reuse', coinId: approved.id, status: 'approved' };

  const own = same.find((coin) => coin.status === 'pending' && coin.submittedByUserId === userId);
  if (own !== undefined) return { kind: 'reuse', coinId: own.id, status: 'pending' };

  return { kind: 'skip' };
}
