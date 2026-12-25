import { SAVED_LIST_FORMAT, removeSetList, savedListPaths } from '@/lib/saved-lists';

/**
 * Always the opposite of SWITCHED_OFF in public/sw.js. To switch the worker off, change both in
 * one deploy (apps/web/README.md): otherwise the page registers the worker again.
 */
export const SERVICE_WORKER_ENABLED: boolean = true;

export const OFFLINE_PATH = '/offline';

const WORKER_URL = '/sw.js';
const CACHE_PREFIX = 'ccc-';
const SHELL_CACHE = 'ccc-shells-v1'; // SHELLS in public/sw.js
const KEEP_SHELLS_LIMIT_MS = 1000;

function workerContainer(): ServiceWorkerContainer | null {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** What a stored page depends on besides the deploy; another variant makes the worker refetch it. */
export function shellVariant(locale: string, theme: string): string {
  return `${SAVED_LIST_FORMAT}|${locale}|${theme}`;
}

async function removeServiceWorker(container: ServiceWorkerContainer): Promise<void> {
  const registrations = await container.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));
  if (typeof caches === 'undefined') return;
  const names = (await caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX));
  await Promise.all(names.map((name) => caches.delete(name)));
}

export async function startServiceWorker(): Promise<void> {
  const container = workerContainer();
  if (!container || !isProduction()) return;
  try {
    if (SERVICE_WORKER_ENABLED) {
      await container.register(WORKER_URL, { scope: '/', updateViaCache: 'none' });
    } else {
      await removeServiceWorker(container);
    }
  } catch {
    // The site works without the worker; only opening it offline doesn't.
  }
}

/** Asks the worker to store the page at `path`, so it opens offline. */
export async function saveShell(path: string, variant: string): Promise<void> {
  const container = workerContainer();
  if (!container || !SERVICE_WORKER_ENABLED || !isProduction()) return;
  try {
    const registration = await container.ready;
    // The list may have been removed (sign-out, deleted set) while the worker was starting.
    if (path !== OFFLINE_PATH && !savedListPaths().includes(path)) return;
    registration.active?.postMessage({ type: 'SAVE_SHELL', path, variant });
  } catch {
    // Not stored this time; the next visit asks again.
  }
}

async function deleteShellsExcept(paths: string[]): Promise<void> {
  const kept = new Set([...paths, OFFLINE_PATH]);
  const cache = await caches.open(SHELL_CACHE);
  const requests = await cache.keys();
  await Promise.all(
    requests
      .filter((request) => !kept.has(new URL(request.url).pathname))
      .map((request) => cache.delete(request)),
  );
}

/**
 * Deletes every stored page but `paths` and /offline. The message goes out before the first
 * await, so the worker finishes the job even if the page is left at once; the direct deletion
 * covers a page the worker doesn't control. Settles within a second.
 */
export async function keepShells(paths: string[]): Promise<void> {
  try {
    workerContainer()?.controller?.postMessage({ type: 'KEEP_SHELLS', paths });
  } catch {
    // The direct deletion below still runs.
  }
  if (typeof caches === 'undefined') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, KEEP_SHELLS_LIMIT_MS);
  });
  await Promise.race([deleteShellsExcept(paths).catch(() => {}), limit]);
  clearTimeout(timer);
}

/** Paths of the stored pages; empty without the Cache API. */
export async function readShellPaths(): Promise<string[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open(SHELL_CACHE);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  } catch {
    return [];
  }
}

/** A set that no longer exists: removes the current account's copy and the page stored for it. */
export function forgetSavedSet(setId: string): void {
  removeSetList(setId);
  void keepShells(savedListPaths());
}
