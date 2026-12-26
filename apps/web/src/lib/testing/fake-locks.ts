import { TAB_LOCK_PREFIX } from '@/lib/pending-owned';

/**
 * An in-memory stand-in for the Web Locks API, which jsdom doesn't have. Shared by every module
 * instance in one test, so two "tabs" (vi.resetModules) see each other's locks.
 */

type LockCallback = (lock: { name: string; mode: 'exclusive' } | null) => unknown;

interface LockOptions {
  ifAvailable?: boolean;
}

export function installFakeLocks(): { closeTab(tabId: string): void; uninstall(): void } {
  const held = new Map<string, symbol>();
  const queues = new Map<string, (() => void)[]>();

  async function request(
    name: string,
    second: LockOptions | LockCallback,
    third?: LockCallback,
  ): Promise<unknown> {
    const options: LockOptions = typeof second === 'function' ? {} : second;
    const callback = typeof second === 'function' ? second : third;
    if (!callback) throw new TypeError('request() needs a callback');
    if (held.has(name)) {
      if (options.ifAvailable) return callback(null);
      await new Promise<void>((resolve) => {
        queues.set(name, [...(queues.get(name) ?? []), resolve]);
      });
    }
    const owner = Symbol(name);
    held.set(name, owner);
    try {
      return await callback({ name, mode: 'exclusive' });
    } finally {
      release(name, owner);
    }
  }

  function release(name: string, owner: symbol): void {
    if (held.get(name) !== owner) return;
    held.delete(name);
    queues.get(name)?.shift()?.();
  }

  function query() {
    return Promise.resolve({
      held: [...held.keys()].map((name) => ({ name, mode: 'exclusive' })),
      pending: [],
    });
  }

  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request, query } });

  return {
    /** The page with this tab id is gone: the browser releases its lock. */
    closeTab(tabId: string) {
      held.delete(TAB_LOCK_PREFIX + tabId);
    },
    uninstall() {
      Reflect.deleteProperty(navigator, 'locks');
    },
  };
}
