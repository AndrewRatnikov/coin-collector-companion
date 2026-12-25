/**
 * Tests for: lib/pwa/service-worker (the page side of the worker)
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/pwa/service-worker.ts
 * Covers criteria: #11, #21, #24, #29, #30 (from prd.md)
 *
 * navigator.serviceWorker and the Cache API are fakes. The "switched off" branch of
 * startServiceWorker depends on a constant and is covered by the step-in-step test plus sw-rules.test.ts.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from '@/lib/auth-token';
import {
  OFFLINE_PATH,
  SERVICE_WORKER_ENABLED,
  forgetSavedSet,
  keepShells,
  readShellPaths,
  saveShell,
  shellVariant,
  startServiceWorker,
} from '@/lib/pwa/service-worker';
import { readSetList, saveSetList, saveWantList } from '@/lib/saved-lists';

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSource = readFileSync(path.resolve(here, '../../../public/sw.js'), 'utf8');

const GAPS = { setId: 'x', ownedCount: 0, totalCount: 0, completionPercent: 0, minGrade: null, slots: [] };
const WANTS = { setCount: 1, missing: [], upgrades: [] };

const register = vi.fn();
const activePost = vi.fn();
const controllerPost = vi.fn();

function stubWorkerSupport() {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      ready: Promise.resolve({ active: { postMessage: activePost } }),
      controller: { postMessage: controllerPost },
      getRegistrations: vi.fn().mockResolvedValue([]),
    },
  });
}

function stubCaches(paths: string[]) {
  const stored = new Set(paths);
  const toPath = (key: string | { url: string }) =>
    new URL(typeof key === 'string' ? key : key.url, 'http://localhost').pathname;
  const cache = {
    keys: vi.fn(async () => [...stored].map((p) => ({ url: `http://localhost${p}` }))),
    delete: vi.fn(async (key: string | { url: string }) => stored.delete(toPath(key))),
    match: vi.fn(async (key: string | { url: string }) => (stored.has(toPath(key)) ? {} : undefined)),
  };
  const open = vi.fn<(name: string) => Promise<typeof cache>>(async () => cache);
  vi.stubGlobal('caches', { open, keys: vi.fn(async () => ['ccc-shells-v1']), delete: vi.fn() });
  return { stored, open };
}

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  register.mockReset();
  register.mockResolvedValue({});
  activePost.mockReset();
  controllerPost.mockReset();
  vi.stubEnv('NODE_ENV', 'production');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('constants', () => {
  it('match the contract', () => {
    expect(OFFLINE_PATH).toBe('/offline');
    expect(shellVariant('en', 'system')).toBe('1|en|system');
    expect(shellVariant('es', 'dark')).toBe('1|es|dark');
  });

  it('keeps the switch in step with SWITCHED_OFF in public/sw.js', () => {
    const match = /^const SWITCHED_OFF = (true|false);/m.exec(workerSource);
    expect(match).not.toBeNull();
    expect(SERVICE_WORKER_ENABLED).toBe(match?.[1] !== 'true');
    expect(SERVICE_WORKER_ENABLED).toBe(true);
  });
});

describe('startServiceWorker', () => {
  it('registers /sw.js without the HTTP cache in production', async () => {
    stubWorkerSupport();

    await startServiceWorker();

    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
  });

  it('registers nothing in development', async () => {
    stubWorkerSupport();
    vi.stubEnv('NODE_ENV', 'development');

    await startServiceWorker();

    expect(register).not.toHaveBeenCalled();
  });

  it('never rejects, with no support or a failed registration', async () => {
    await expect(startServiceWorker()).resolves.toBeUndefined();

    stubWorkerSupport();
    register.mockRejectedValue(new Error('nope'));
    await expect(startServiceWorker()).resolves.toBeUndefined();
  });
});

describe('saveShell', () => {
  it('asks the active worker to save /offline', async () => {
    stubWorkerSupport();

    await saveShell('/offline', '1|en|dark');

    expect(activePost).toHaveBeenCalledWith({ type: 'SAVE_SHELL', path: '/offline', variant: '1|en|dark' });
  });

  it('asks for a list only while that list is saved', async () => {
    stubWorkerSupport();

    await saveShell('/want-list', '1|en|system');
    expect(activePost).not.toHaveBeenCalled();

    saveWantList(WANTS, 1);
    await saveShell('/want-list', '1|en|system');
    expect(activePost).toHaveBeenCalledWith({ type: 'SAVE_SHELL', path: '/want-list', variant: '1|en|system' });
  });

  it('does nothing in development, and resolves without support', async () => {
    await expect(saveShell('/offline', 'v')).resolves.toBeUndefined();

    stubWorkerSupport();
    vi.stubEnv('NODE_ENV', 'development');
    await saveShell('/offline', 'v');
    expect(activePost).not.toHaveBeenCalled();
  });
});

describe('keepShells and readShellPaths', () => {
  it('posts to the controller at once and deletes every other shell but /offline', async () => {
    stubWorkerSupport();
    const { stored, open } = stubCaches(['/offline', '/want-list', '/sets/a/missing', '/sets/b/missing']);

    const done = keepShells(['/sets/b/missing']);

    expect(controllerPost).toHaveBeenCalledWith({ type: 'KEEP_SHELLS', paths: ['/sets/b/missing'] });
    await done;
    expect(open).toHaveBeenCalledWith('ccc-shells-v1');
    expect([...stored].sort()).toEqual(['/offline', '/sets/b/missing']);
  });

  it('settles within 1 second when the Cache API hangs', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('caches', { open: () => new Promise(() => {}) });
    const settled = vi.fn();

    void keepShells([]).then(settled);
    await vi.advanceTimersByTimeAsync(1100);

    expect(settled).toHaveBeenCalled();
  });

  it('lists the stored shell paths, and nothing without the Cache API', async () => {
    await expect(readShellPaths()).resolves.toEqual([]);
    await expect(keepShells([])).resolves.toBeUndefined();

    stubCaches(['/offline', '/sets/a/missing']);
    expect((await readShellPaths()).sort()).toEqual(['/offline', '/sets/a/missing']);
  });
});

describe('forgetSavedSet', () => {
  it('removes the copy and keeps the shells of the remaining lists', () => {
    stubWorkerSupport();
    saveWantList(WANTS, 1);
    saveSetList('a', { name: 'A', gaps: GAPS }, 1);
    saveSetList('b', { name: 'B', gaps: GAPS }, 1);

    forgetSavedSet('a');

    expect(readSetList('a')).toBeNull();
    expect(readSetList('b')).not.toBeNull();
    const message = controllerPost.mock.calls.at(-1)?.[0] as { type: string; paths: string[] };
    expect(message.type).toBe('KEEP_SHELLS');
    expect([...message.paths].sort()).toEqual(['/sets/b/missing', '/want-list']);
  });
});
