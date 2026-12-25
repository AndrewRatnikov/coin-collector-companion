import type { ChecklistProgressItem } from '@coin-collector/shared';

// Pure part of GET /sets/checklist-progress: no Nest or Prisma imports.

// Most owned coins first; ties by name (English collation), then id (code-unit order). Same rule
// as the /sets/summary suggestion.
export function compareChecklistProgress(a: ChecklistProgressItem, b: ChecklistProgressItem): number {
  if (a.ownedCount !== b.ownedCount) return b.ownedCount - a.ownedCount;
  const byName = a.name.localeCompare(b.name, 'en');
  if (byName !== 0) return byName;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

// Newest first: createdAt desc, then id desc.
function isNewer(
  a: { id: string; createdAt: Date },
  b: { id: string; createdAt: Date },
): boolean {
  const byDate = a.createdAt.getTime() - b.createdAt.getTime();
  if (byDate !== 0) return byDate > 0;
  return a.id > b.id;
}

/**
 * The checklists the caller owns at least one coin of. `ownedChecklistCoins` has one row per
 * distinct owned coin in a checklist (`@@unique([canonicalSetId, coinId])`); `clonedSets` are the
 * caller's sets, and the newest one cloned from a checklist becomes its `yourSetId`.
 */
export function buildChecklistProgress(
  checklists: { id: string; name: string; coinCount: number }[],
  ownedChecklistCoins: { canonicalSetId: string }[],
  clonedSets: { id: string; clonedFromCanonicalId: string | null; createdAt: Date }[],
): ChecklistProgressItem[] {
  const ownedPerChecklist = new Map<string, number>();
  for (const row of ownedChecklistCoins) {
    ownedPerChecklist.set(row.canonicalSetId, (ownedPerChecklist.get(row.canonicalSetId) ?? 0) + 1);
  }

  const newestClone = new Map<string, { id: string; createdAt: Date }>();
  for (const set of clonedSets) {
    if (set.clonedFromCanonicalId === null) continue;
    const current = newestClone.get(set.clonedFromCanonicalId);
    if (!current || isNewer(set, current)) {
      newestClone.set(set.clonedFromCanonicalId, set);
    }
  }

  const items: ChecklistProgressItem[] = [];
  for (const checklist of checklists) {
    const ownedCount = ownedPerChecklist.get(checklist.id) ?? 0;
    if (ownedCount === 0) continue;
    items.push({
      id: checklist.id,
      name: checklist.name,
      ownedCount,
      coinCount: checklist.coinCount,
      yourSetId: newestClone.get(checklist.id)?.id ?? null,
    });
  }
  return items.sort(compareChecklistProgress);
}
