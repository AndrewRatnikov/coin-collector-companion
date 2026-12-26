/**
 * The "Circulation coins only" rule: a coin sold only to collectors doesn't count in a set whose
 * switch is on. Pass the switch only for the set's owner; undefined counts every coin.
 */
export function isNotCounted(circulationOnly: boolean | undefined, coin: { collectorOnly?: boolean }): boolean {
  return circulationOnly === true && coin.collectorOnly === true;
}

/**
 * The set without the owner's private `circulationOnly`, for public responses. Returns the same
 * object when the key is absent; never mutates its input.
 */
export function withoutCirculationOnly<T extends object>(set: T): Omit<T, 'circulationOnly'> {
  if (!('circulationOnly' in set)) return set;
  const rest: T & { circulationOnly?: unknown } = { ...set };
  delete rest.circulationOnly;
  return rest;
}
