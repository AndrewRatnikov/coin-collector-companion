// @vitest-environment node
/**
 * Tests for: public/sw.js (what it caches, what it never caches, the fallback)
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → public/sw.js, Approach 4
 * Covers criteria: #22, #23, #25, #27, #28, #29 (from prd.md)
 *
 * The worker file is read and run with fake self, caches and fetch. No real network or Cache API.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = readFileSync(path.resolve(here, '../../../public/sw.js'), 'utf8');

const ORIGIN = 'https://app.test';
const SHELLS = 'ccc-shells-v1';
const ASSETS = 'ccc-assets-v1';
const START = new Date('2026-10-01T12:00:00.000Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

type Key = string | { url: string };
interface Stored {
  body: string;
  headers: [string, string][];
}

const absolute = (key: Key) => new URL(typeof key === 'string' ? key : key.url, ORIGIN).href;
const withoutQuery = (url: string) => url.split('?')[0];

class FakeCache {
  entries = new Map<string, Stored>();
  async match(key: Key, options?: { ignoreSearch?: boolean }) {
    const url = absolute(key);
    let found = this.entries.get(url);
    if (!found && options?.ignoreSearch) {
      found = [...this.entries].find(([k]) => withoutQuery(k) === withoutQuery(url))?.[1];
    }
    return found ? new Response(found.body, { headers: found.headers }) : undefined;
  }
  async put(key: Key, response: Response) {
    const body = await response.text();
    this.entries.set(absolute(key), { body, headers: [...response.headers] });
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
  async delete(key: Key) {
    return this.entries.delete(absolute(key));
  }
}

const SHELL_HTML = [
  '<html><head><link rel="stylesheet" href="/_next/static/css/a.css"></head><body>',
  '<script src="/_next/static/chunks/main.js"></script>',
  '<img srcset="/_next/image?url=%2Flogo.png&amp;w=64&amp;q=75 1x, /_next/image?url=%2Flogo.png&amp;w=128&amp;q=75 2x">',
  '<img src="/_next/image?url=%2F%2Fevil.test%2Fx.png&amp;w=64&amp;q=75">',
  '<img src="/_next/image?url=https%3A%2F%2Fphotos.test%2Fcoin.png&amp;w=64&amp;q=75">',
  '<a href="/catalog">Catalog</a></body></html>',
].join('');

const SHELL_ASSETS = [
  '/_next/image?url=%2Flogo.png&w=128&q=75',
  '/_next/image?url=%2Flogo.png&w=64&q=75',
  '/_next/static/chunks/main.js',
  '/_next/static/css/a.css',
];

function htmlResponse(body: string, status = 200) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

function loadWorker(source = SOURCE) {
  const stores = new Map<string, FakeCache>();
  const caches = {
    async open(name: string) {
      let cache = stores.get(name);
      if (!cache) {
        cache = new FakeCache();
        stores.set(name, cache);
      }
      return cache;
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => undefined) },
    registration: { unregister: vi.fn(async () => true) },
    location: { origin: ORIGIN },
  };
  const network = {
    handler: async (url: string): Promise<Response> =>
      url.includes('/_next/') ? new Response(`asset ${url}`) : htmlResponse(SHELL_HTML),
  };
  const fetchMock = vi.fn<(input: Key, init?: RequestInit) => Promise<Response>>((input) =>
    network.handler(absolute(input)),
  );
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchMock);

  async function emit(type: string, fields: Record<string, unknown> = {}) {
    const waits: Promise<unknown>[] = [];
    listeners.get(type)?.({ ...fields, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  }
  function request(url: string, init: { method?: string; mode?: string; headers?: HeadersInit } = {}) {
    let responded: Promise<Response> | undefined;
    listeners.get('fetch')?.({
      request: {
        url: absolute(url),
        method: init.method ?? 'GET',
        mode: init.mode ?? 'navigate',
        headers: new Headers(init.headers),
      },
      respondWith: (p: Promise<Response>) => {
        responded = Promise.resolve(p);
      },
    });
    return responded;
  }
  const save = (p: string, variant = '1|en|system') =>
    emit('message', { data: { type: 'SAVE_SHELL', path: p, variant } });
  const keep = (paths: string[]) => emit('message', { data: { type: 'KEEP_SHELLS', paths } });
  const paths = (name: string) =>
    [...(stores.get(name)?.entries.keys() ?? [])].map((url) => url.replace(ORIGIN, '')).sort();
  const fetched = () => fetchMock.mock.calls.map(([input]) => absolute(input).replace(ORIGIN, '')).sort();
  const goDown = () => {
    network.handler = async () => {
      throw new TypeError('offline');
    };
  };
  const answer = (status: number) => {
    network.handler = async () => htmlResponse(`live ${status}`, status);
  };

  return { stores, self, network, fetchMock, emit, request, save, keep, paths, fetched, goDown, answer, caches };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('saving page shells', () => {
  it('stores a list shell with its saved time and variant, and exactly the same-origin assets it names', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    const sw = loadWorker();

    await sw.save('/want-list', '1|es|dark');

    expect(sw.paths(SHELLS)).toEqual(['/want-list']);
    const shell = await (await sw.caches.open(SHELLS)).match('/want-list');
    expect(shell?.headers.get('X-Saved-At')).toBe(String(START));
    expect(shell?.headers.get('X-Variant')).toBe('1|es|dark');
    expect(await shell?.text()).toBe(SHELL_HTML);
    expect(sw.paths(ASSETS)).toEqual(SHELL_ASSETS);
    expect(sw.fetched()).toEqual(['/want-list', ...SHELL_ASSETS].sort());
    expect(sw.fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: 'same-origin', cache: 'no-store' });
  });

  it.each(['/sets/abc/missing', '/offline'])('saves %s', async (p) => {
    const sw = loadWorker();
    await sw.save(p);
    expect(sw.paths(SHELLS)).toEqual([p]);
  });

  it.each(['/', '/catalog', '/auth/callback', '/relay/e', '/sets/abc', '/settings', '/api/sets/wants'])(
    'never fetches or stores %s',
    async (p) => {
      const sw = loadWorker();
      await sw.save(p);
      expect(sw.fetchMock).not.toHaveBeenCalled();
      expect(sw.paths(SHELLS)).toEqual([]);
    },
  );

  it.each([
    ['an error status', () => htmlResponse(SHELL_HTML, 500)],
    ['a redirect', () => Object.defineProperty(htmlResponse(SHELL_HTML), 'redirected', { value: true })],
    ['a non-HTML answer', () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })],
  ])('stores no shell for %s', async (_label, make) => {
    const sw = loadWorker();
    sw.network.handler = async () => make();

    await sw.save('/want-list');

    expect(sw.paths(SHELLS)).toEqual([]);
  });

  it('stores no shell when one of its assets fails', async () => {
    const sw = loadWorker();
    sw.network.handler = async (url) => {
      if (url.endsWith('main.js')) return new Response('no', { status: 404 });
      return url.includes('/_next/') ? new Response('asset') : htmlResponse(SHELL_HTML);
    };

    await sw.save('/want-list');

    expect(sw.paths(SHELLS)).toEqual([]);
  });

  it('refetches only for a new variant or a shell over 24 hours old', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    const sw = loadWorker();
    const shellFetches = () => sw.fetched().filter((u) => u === '/want-list').length;

    await sw.save('/want-list', '1|en|system');
    await sw.save('/want-list', '1|en|system');
    expect(shellFetches()).toBe(1);

    await sw.save('/want-list', '1|es|system');
    expect(shellFetches()).toBe(2);

    vi.setSystemTime(START + DAY + 1000);
    await sw.save('/want-list', '1|es|system');
    expect(shellFetches()).toBe(3);
  });

  it('install takes over at once and saves only /offline, which is later labelled without a second fetch', async () => {
    const sw = loadWorker();

    await sw.emit('install');

    expect(sw.self.skipWaiting).toHaveBeenCalled();
    expect(sw.paths(SHELLS)).toEqual(['/offline']);
    expect(sw.fetched()).toEqual(['/offline', ...SHELL_ASSETS].sort());

    await sw.save('/offline', '1|en|dark');

    expect(sw.fetched().filter((u) => u === '/offline')).toHaveLength(1);
    const shell = await (await sw.caches.open(SHELLS)).match('/offline');
    expect(shell?.headers.get('X-Variant')).toBe('1|en|dark');
  });
});

describe('cleanup', () => {
  it('drops other shells, keeps /offline, and deletes unused assets only a day later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    const sw = loadWorker();
    sw.network.handler = async (url) => {
      if (url.includes('/_next/')) return new Response('asset');
      const own = url.endsWith('/want-list') ? 'want' : 'off';
      return htmlResponse(`<script src="/_next/static/${own}.js"></script><script src="/_next/static/shared.js"></script>`);
    };
    await sw.save('/offline');
    await sw.save('/want-list');

    await sw.keep([]);

    expect(sw.paths(SHELLS)).toEqual(['/offline']);
    expect(sw.paths(ASSETS)).toContain('/_next/static/want.js');

    vi.setSystemTime(START + DAY - 1000);
    await sw.keep([]);
    expect(sw.paths(ASSETS)).toContain('/_next/static/want.js');

    vi.setSystemTime(START + DAY + 1000);
    await sw.keep([]);
    expect(sw.paths(ASSETS)).toEqual(['/_next/static/off.js', '/_next/static/shared.js']);
  });

  it('does not store a shell whose list was dropped while it was being saved', async () => {
    const sw = loadWorker();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    sw.network.handler = async (url) => {
      if (url.includes('/_next/')) return new Response('asset');
      await gate;
      return htmlResponse(SHELL_HTML);
    };

    const saving = sw.save('/want-list');
    await vi.waitFor(() => expect(sw.fetchMock).toHaveBeenCalled());
    await sw.keep([]);
    release();
    await saving;

    expect(sw.paths(SHELLS)).toEqual([]);
  });

  it('activate deletes old app caches, leaves other caches and claims the clients', async () => {
    const sw = loadWorker();
    for (const name of ['ccc-shells-v0', SHELLS, ASSETS, 'someone-else']) await sw.caches.open(name);

    await sw.emit('activate');

    expect([...sw.stores.keys()].sort()).toEqual([ASSETS, SHELLS, 'someone-else'].sort());
    expect(sw.self.clients.claim).toHaveBeenCalled();
    expect(sw.self.registration.unregister).not.toHaveBeenCalled();
  });
});

describe('requests the worker leaves alone', () => {
  it.each([
    ['a POST', '/want-list', { method: 'POST' }],
    ['a request with Authorization', '/_next/static/a.js', { mode: 'cors', headers: { Authorization: 'Bearer t' } }],
    ['another origin', 'https://api.test/api/sets/wants', { mode: 'cors' }],
    ['/relay', '/relay/e', { mode: 'cors' }],
    ['a /relay navigation', '/relay', {}],
    ['a same-origin data request', '/api/sets/wants', { mode: 'cors' }],
  ])('does not handle %s', (_label, url, init) => {
    const sw = loadWorker();
    expect(sw.request(url, init)).toBeUndefined();
  });

  it('never stores what passes through a navigation, including /auth pages', async () => {
    const sw = loadWorker();
    for (const url of ['/want-list', '/auth/callback?code=1', '/catalog']) {
      await sw.request(url);
    }
    expect(sw.paths(SHELLS)).toEqual([]);
    expect(sw.paths(ASSETS)).toEqual([]);
  });
});

describe('navigation fallback', () => {
  async function ready(saved: string[]) {
    const sw = loadWorker();
    for (const p of saved) await sw.save(p);
    return sw;
  }
  const location = (response?: Response) => response?.headers.get('Location');

  it('goes to the network first, even when a shell is stored', async () => {
    const sw = await ready(['/offline', '/want-list']);
    sw.answer(200);

    expect(await (await sw.request('/want-list'))?.text()).toBe('live 200');
  });

  it.each(['/want-list', '/want-list/', '/sets/abc/missing', '/offline'])(
    'serves the stored shell for %s with no network',
    async (url) => {
      const sw = await ready(['/offline', url.replace(/\/$/, '')]);
      sw.goDown();

      const response = await sw.request(url);

      expect(response?.status).toBe(200);
      expect(await response?.text()).toBe(SHELL_HTML);
    },
  );

  it.each(['/', '/catalog', '/auth/callback', '/sets/unsaved/missing'])('redirects %s to /offline', async (url) => {
    const sw = await ready(['/offline', '/want-list']);
    sw.goDown();

    const response = await sw.request(url);

    expect(response?.status).toBe(302);
    expect(location(response)).toBe(`${ORIGIN}/offline`);
  });

  it('fails as the network did when nothing is stored', async () => {
    const sw = await ready([]);
    sw.goDown();

    await expect(sw.request('/catalog')).rejects.toThrow('offline');
  });

  it('uses the shell for a 500 on a saved list, and passes a 4xx through', async () => {
    const sw = await ready(['/offline', '/want-list']);

    sw.answer(503);
    expect(await (await sw.request('/want-list'))?.text()).toBe(SHELL_HTML);

    sw.answer(404);
    expect((await sw.request('/want-list'))?.status).toBe(404);
  });

  it('passes a 500 through for other pages and for a list with no shell', async () => {
    const sw = await ready(['/offline', '/want-list']);
    sw.answer(500);

    expect((await sw.request('/catalog'))?.status).toBe(500);
    expect((await sw.request('/sets/unsaved/missing'))?.status).toBe(500);
  });

  it('treats a 500 on / as a failure only when some list shell is stored', async () => {
    const withList = await ready(['/offline', '/want-list']);
    withList.answer(500);
    expect(location(await withList.request('/'))).toBe(`${ORIGIN}/offline`);

    const without = await ready(['/offline']);
    without.answer(500);
    expect((await without.request('/'))?.status).toBe(500);
  });

  it('gives a saved list 5 seconds before serving the shell, and other pages no limit', async () => {
    const sw = await ready(['/offline', '/want-list']);
    sw.network.handler = () => new Promise<Response>(() => {});
    vi.useFakeTimers();
    const list = vi.fn();
    const other = vi.fn();
    void sw.request('/want-list')?.then(list);
    void sw.request('/catalog')?.then(other);

    await vi.advanceTimersByTimeAsync(4900);
    expect(list).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await vi.waitFor(() => expect(list).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(other).not.toHaveBeenCalled();
  });
});

describe('static files', () => {
  it('serves stored files without the network, ignoring a deployment query only for /_next/static', async () => {
    const sw = loadWorker();
    await sw.save('/want-list');
    sw.goDown();

    const script = await sw.request('/_next/static/chunks/main.js?dpl=abc', { mode: 'no-cors' });
    expect(await script?.text()).toContain('/_next/static/chunks/main.js');

    const image = await sw.request('/_next/image?url=%2Flogo.png&w=64&q=75', { mode: 'no-cors' });
    expect(image?.status).toBe(200);

    await expect(sw.request('/_next/image?url=%2Fother.png&w=64&q=75', { mode: 'no-cors' })).rejects.toThrow();
  });

  it('does not store a file it had to fetch', async () => {
    const sw = loadWorker();

    await sw.request('/_next/static/chunks/other.js', { mode: 'no-cors' });

    expect(sw.paths(ASSETS)).toEqual([]);
  });
});

describe('switched off', () => {
  const OFF = SOURCE.replace('const SWITCHED_OFF = false;', 'const SWITCHED_OFF = true;');

  it('deletes the app caches, unregisters and stops handling anything', async () => {
    expect(OFF).not.toBe(SOURCE);
    const sw = loadWorker(OFF);
    for (const name of [SHELLS, ASSETS, 'someone-else']) await sw.caches.open(name);

    await sw.emit('install');
    await sw.emit('activate');
    await sw.save('/want-list');

    expect([...sw.stores.keys()]).toEqual(['someone-else']);
    expect(sw.self.registration.unregister).toHaveBeenCalled();
    expect(sw.self.skipWaiting).toHaveBeenCalled();
    expect(sw.request('/want-list')).toBeUndefined();
    expect(sw.fetchMock).not.toHaveBeenCalled();
  });
});
