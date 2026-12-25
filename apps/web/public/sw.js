// Service worker: opens the saved want lists with no signal. Hand-written, no dependency.
// It holds page shells (HTML) and the static files they need. It never holds list data, API
// responses, /auth pages or /relay: list data lives in localStorage (src/lib/saved-lists.ts).
//
// TO SWITCH THE WORKER OFF, in one deploy: set SWITCHED_OFF to true here and
// SERVICE_WORKER_ENABLED to false in src/lib/pwa/service-worker.ts (a test keeps the two in step).
// On its next online visit each client deletes the caches and unregisters. See apps/web/README.md.
const SWITCHED_OFF = false;

const CACHE_PREFIX = 'ccc-';
const SHELLS = 'ccc-shells-v1'; // keyed by path; also read by src/lib/pwa/service-worker.ts
const ASSETS = 'ccc-assets-v1';
const OFFLINE_PATH = '/offline';
const NAVIGATION_TIMEOUT_MS = 5000;
const SHELL_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

const LIST_PATH = /^\/(?:want-list|sets\/[^/]+\/missing)$/;
const PAGE_ASSET = /\/_next\/static\/[^"'\\\s<>)]+|\/_next\/image\?url=%2F(?!%2F)[^"'\\\s<>,)]+/g;

function normalizePath(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function isSavablePath(path) {
  return path === OFFLINE_PATH || LIST_PATH.test(path);
}

function assetUrls(html) {
  const found =
    html
      .replace(/&amp;/g, '&')
      .replace(/\\u0026/g, '&')
      .match(PAGE_ASSET) || [];
  return [...new Set(found)];
}

function withHeaders(response, extra) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(extra)) {
    if (value === null) headers.delete(name);
    else headers.set(name, value);
  }
  return new Response(response.body, { status: 200, headers });
}

// Static files are content-hashed, so a deployment query (?dpl=) doesn't matter; image URLs differ by query.
function matchAsset(assets, url) {
  return assets.match(url, { ignoreVary: true, ignoreSearch: url.includes('/_next/static/') });
}

const savesInFlight = new Map(); // path -> { cancelled }

async function saveShell(path, variant) {
  if (!isSavablePath(path)) return;
  const shells = await caches.open(SHELLS);
  const current = await shells.match(path);
  if (current) {
    const age = Date.now() - Number(current.headers.get('X-Saved-At'));
    const savedFor = current.headers.get('X-Variant');
    if (age < SHELL_MAX_AGE_MS && savedFor === variant) return;
    if (age < SHELL_MAX_AGE_MS && savedFor === '') {
      // Saved moments ago by `install`, which can't know the variant: label it, don't fetch it again.
      await shells.put(path, withHeaders(current, { 'X-Variant': variant }));
      return;
    }
  }
  const save = { cancelled: false };
  savesInFlight.set(path, save);
  try {
    const response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'text/html' },
    });
    const type = response.headers.get('Content-Type') || '';
    if (!response.ok || response.redirected || !type.includes('text/html'))
      throw new Error(`Could not save ${path}`);
    const html = await response.text();
    const assets = await caches.open(ASSETS);
    await Promise.all(
      assetUrls(html).map(async (url) => {
        if (await matchAsset(assets, url)) return;
        const asset = await fetch(url);
        if (!asset.ok) throw new Error(`Could not save ${url}`);
        await assets.put(url, asset);
      }),
    );
    if (save.cancelled) return;
    await shells.put(
      path,
      new Response(html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Saved-At': String(Date.now()),
          'X-Variant': variant,
        },
      }),
    );
  } finally {
    if (savesInFlight.get(path) === save) savesInFlight.delete(path);
  }
  await collectGarbage();
}

async function collectGarbage() {
  const shells = await caches.open(SHELLS);
  const assets = await caches.open(ASSETS);
  const needed = new Set();
  for (const request of await shells.keys()) {
    const shell = await shells.match(request);
    if (!shell) continue;
    for (const url of assetUrls(await shell.text()))
      needed.add(new URL(url, self.location.origin).href);
  }
  for (const request of await assets.keys()) {
    const asset = await assets.match(request);
    if (!asset) continue;
    const orphanedAt = asset.headers.get('X-Orphaned-At');
    if (needed.has(request.url)) {
      if (orphanedAt) await assets.put(request, withHeaders(asset, { 'X-Orphaned-At': null }));
    } else if (!orphanedAt) {
      await assets.put(request, withHeaders(asset, { 'X-Orphaned-At': String(Date.now()) }));
    } else if (Date.now() - Number(orphanedAt) > ORPHAN_GRACE_MS) {
      await assets.delete(request);
    }
  }
}

async function keepShells(keep) {
  const kept = new Set([...keep, OFFLINE_PATH]);
  for (const [path, save] of savesInFlight) if (!kept.has(path)) save.cancelled = true;
  const shells = await caches.open(SHELLS);
  for (const request of await shells.keys()) {
    if (!kept.has(new URL(request.url).pathname)) await shells.delete(request);
  }
  await collectGarbage();
}

function fetchWithin(request, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Navigation timed out')), ms);
    fetch(request)
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

async function hasListShell(shells) {
  const keys = await shells.keys();
  return keys.some((request) => LIST_PATH.test(new URL(request.url).pathname));
}

async function handleNavigation(request) {
  const path = normalizePath(new URL(request.url).pathname);
  const shells = await caches.open(SHELLS);
  const shell = isSavablePath(path) ? await shells.match(path) : undefined;
  const impatient =
    path === '/' ? await hasListShell(shells) : LIST_PATH.test(path) && Boolean(shell);
  let failure;
  try {
    const response = await (impatient
      ? fetchWithin(request, NAVIGATION_TIMEOUT_MS)
      : fetch(request));
    if (!impatient || response.status < 500) return response;
    failure = response;
  } catch (error) {
    failure = error;
  }
  if (shell) return shell;
  if (path !== OFFLINE_PATH && (await shells.match(OFFLINE_PATH))) {
    return Response.redirect(new URL(OFFLINE_PATH, self.location.origin).href, 302);
  }
  if (failure instanceof Response) return failure;
  throw failure;
}

async function assetFromCache(request) {
  const cached = await matchAsset(await caches.open(ASSETS), request.url);
  return cached || fetch(request);
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  if (!SWITCHED_OFF) event.waitUntil(saveShell(OFFLINE_PATH, ''));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith(CACHE_PREFIX));
      const keep = SWITCHED_OFF ? [] : [SHELLS, ASSETS];
      await Promise.all(
        names.filter((name) => !keep.includes(name)).map((name) => caches.delete(name)),
      );
      if (SWITCHED_OFF) await self.registration.unregister();
      else await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (SWITCHED_OFF || !event.data) return;
  const { type, path, variant, paths } = event.data;
  if (type === 'SAVE_SHELL') event.waitUntil(saveShell(path, variant).catch(() => {}));
  if (type === 'KEEP_SHELLS') event.waitUntil(keepShells(paths));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (SWITCHED_OFF || request.method !== 'GET' || request.headers.has('Authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/relay(\/|$)/.test(url.pathname)) return;
  if (request.mode === 'navigate') event.respondWith(handleNavigation(request));
  else if (/^\/_next\/(static\/|image$)/.test(url.pathname))
    event.respondWith(assetFromCache(request));
});
