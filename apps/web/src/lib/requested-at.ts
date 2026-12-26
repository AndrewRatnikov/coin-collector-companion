import { replaceEqualDeep } from '@tanstack/react-query';

/**
 * When a query's data was requested. `dataUpdatedAt` says when it arrived, which is not enough to
 * tell whether it can already contain a coin sent in the meantime.
 */
const requestTimes = new WeakMap<object, number>();

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/** Runs the request and remembers for its answer when it started. */
export async function withRequestedAt<T extends object>(request: () => Promise<T>): Promise<T> {
  const requestedAt = Date.now();
  const data = await request();
  if (isObject(data)) requestTimes.set(data, requestedAt);
  return data;
}

/** 0 when unknown: older than anything. */
export function requestedAtOf(data: object | undefined): number {
  return (data && requestTimes.get(data)) ?? 0;
}

/**
 * For a query's `structuralSharing`: React Query's own sharing, then the request time moves to the
 * object that is kept. A value without one (an optimistic update) keeps the old data's time.
 */
export function shareKeepingRequestedAt(oldData: unknown, newData: unknown): unknown {
  const requestedAt =
    (isObject(newData) ? requestTimes.get(newData) : undefined) ??
    (isObject(oldData) ? requestTimes.get(oldData) : undefined);
  const shared: unknown = replaceEqualDeep(oldData, newData);
  if (requestedAt !== undefined && isObject(shared)) requestTimes.set(shared, requestedAt);
  return shared;
}
