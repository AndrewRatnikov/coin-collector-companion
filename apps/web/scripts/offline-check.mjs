/**
 * Checks the installable app in a real browser, against a production build and a stub API:
 * open both want lists online, close the browser, stop the servers, reopen and read them, mark a
 * coin as owned, reopen again and reconnect to see it sent once, then sign out offline and confirm
 * that nothing is left. Uses only localhost.
 *
 *   OFFLINE_CHECK_OUT=/tmp/shots node apps/web/scripts/offline-check.mjs
 *
 * It uses the web app's @playwright/test and its Chromium (`pnpm --filter web exec playwright
 * install chromium` once). PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs uses another copy.
 *
 * "Offline" means the servers are stopped and navigator.onLine is false. Playwright's own
 * setOffline() doesn't reliably reach the service worker after a relaunch. The browser's HTTP
 * cache is cleared first, so it can't hide a file that the worker failed to store.
 *
 * Exits non-zero on the first failed step. Screenshots go to OFFLINE_CHECK_OUT (default: a new
 * temporary folder).
 */
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB_DIR = fileURLToPath(new URL('..', import.meta.url));
const NEXT_BIN = createRequire(path.join(WEB_DIR, 'package.json')).resolve('next/dist/bin/next');
const API_PREFIX = '/api/v1';
const WAIT_MS = 20_000;

const ACCOUNT_ID = 'offline-check-user';
const SET_ID = '0ff11e00-0000-4000-8000-000000000001';
const SET_NAME = 'Offline check cents';
const SET_PATH = `/sets/${SET_ID}/missing`;
const LIST_PATHS = ['/want-list', SET_PATH];

const OFFLINE_NOTICE = 'Offline. Saved ';
const NOT_REFRESHED_NOTICE = 'Couldn’t refresh. Saved ';
const SPANISH_NOTICE = 'Sin conexión. Guardada el ';
const ONE_WAITING = '1 coin waiting to be saved';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function until(probe, message, timeoutMs = WAIT_MS) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await probe()) return;
    if (Date.now() > deadline) throw new Error(`Timed out: ${message}`);
    await sleep(100);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, 'localhost', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// ---- Stub API

const DATE = '2026-01-01T00:00:00.000Z';

function coin(number, year, mintMark) {
  return {
    id: `0ff11e00-0000-4000-9000-${String(number).padStart(12, '0')}`,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark,
    variety: 'Lincoln Wheat',
    name: 'Lincoln Wheat Cent',
    obverseImageUrl: null,
    obverseImageSource: null,
    obverseImageLicense: null,
    reverseImageUrl: null,
    reverseImageSource: null,
    reverseImageLicense: null,
    combinedImageUrl: null,
    combinedImageSource: null,
    combinedImageLicense: null,
    combinedObverseHalf: 'left',
    defaultSide: 'obverse',
    diameterMm: 19,
    weightG: 3.1,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: DATE,
    updatedAt: DATE,
  };
}

const COINS = [coin(1, 1941, ''), coin(2, 1941, 'D'), coin(3, 1942, 'S'), coin(4, 1943, 'D')];
/** 1942-S, the coin that is marked offline. */
const MARKED = COINS[2];
/** Changed by PATCH /collection. */
const owned = new Set([COINS[0].id]);
const SET = {
  id: SET_ID,
  userId: ACCOUNT_ID,
  name: SET_NAME,
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  minGrade: null,
  createdAt: DATE,
  updatedAt: DATE,
};

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const ACCESS_TOKEN = `${base64url({ alg: 'none' })}.${base64url({ sub: ACCOUNT_ID })}.stub`;

/** A function is called for each request, so its answer follows `owned`. */
const ANSWERS = {
  'POST /auth/login': { accessToken: ACCESS_TOKEN },
  'GET /auth/me': {
    id: ACCOUNT_ID,
    email: 'offline-check@example.com',
    createdAt: DATE,
    role: 'user',
    hasPassword: true,
    providers: [],
  },
  'GET /sets': [{ ...SET, ownedCount: 1, totalCount: COINS.length, firstMissing: '1941-D' }],
  'GET /sets/summary': { uniqueMissingCount: 3, collectionCount: 1, suggestedSet: null },
  'GET /sets/memberships': [],
  'GET /collection': [],
  'GET /sets/wants': () => ({
    setCount: 1,
    missing: COINS.filter((item) => !owned.has(item.id)).map((item) => ({
      coin: item,
      sets: [{ id: SET_ID, name: SET_NAME }],
    })),
    upgrades: [],
  }),
  [`GET /sets/public/${SET_ID}`]: {
    ...SET,
    coins: COINS.map((item, position) => ({ id: `slot-${position}`, position, coin: item })),
  },
  [`GET /sets/${SET_ID}/gaps`]: () => ({
    setId: SET_ID,
    ownedCount: owned.size,
    totalCount: COINS.length,
    completionPercent: Math.round((owned.size / COINS.length) * 100),
    minGrade: null,
    slots: COINS.map((item, position) => ({
      id: `slot-${position}`,
      position,
      coin: item,
      owned: owned.has(item.id),
      grade: null,
    })),
  }),
};

/**
 * `mode` changes only the /sets answers: 'ok', 'error' (500) or 'slow' (7 seconds). `patches` holds
 * the body of every PATCH /collection.
 */
const api = { mode: 'ok', logouts: 0, patches: [], server: null };

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function answer(request, response) {
  const headers = {
    'Access-Control-Allow-Origin': request.headers.origin ?? '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
    'Content-Type': 'application/json',
  };
  const send = (status, body) => {
    response.writeHead(status, headers);
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const route = new URL(request.url, 'http://stub').pathname.slice(API_PREFIX.length);
  if (request.method === 'PATCH' && route === '/collection') {
    const { coinIds, owned: nowOwned } = await readJson(request);
    api.patches.push({ coinIds, owned: nowOwned });
    for (const id of coinIds) {
      if (nowOwned) owned.add(id);
      else owned.delete(id);
    }
    return send(200, { coinIds, owned: nowOwned });
  }
  request.resume();
  if (request.method === 'OPTIONS') return send(204);
  if (request.method === 'POST' && route === '/auth/logout') {
    api.logouts += 1;
    return send(204);
  }
  if (route.startsWith('/sets')) {
    if (api.mode === 'error') return send(500, { message: 'Stub error' });
    if (api.mode === 'slow') await sleep(7000);
  }
  const stored = ANSWERS[`${request.method} ${route}`];
  const body = typeof stored === 'function' ? stored() : stored;
  return body === undefined ? send(404, { message: 'Not in the stub' }) : send(200, body);
}

function startApi(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => void answer(request, response));
    server.on('error', reject);
    server.listen(port, 'localhost', () => {
      api.server = server;
      resolve();
    });
  });
}

function stopApi() {
  return new Promise((resolve) => {
    if (!api.server) return resolve();
    api.server.close(() => resolve());
    api.server.closeAllConnections();
    api.server = null;
  });
}

// ---- Next

const children = new Set();

/** Runs `next` in its own process group, so its workers are stopped with it. */
function runNext(args, env) {
  const child = spawn(process.execPath, [NEXT_BIN, ...args], {
    cwd: WEB_DIR,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: true,
  });
  children.add(child);
  child.on('exit', () => children.delete(child));
  return child;
}

function killGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    // Already gone.
  }
}

async function stopChild(child) {
  if (!children.has(child)) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  killGroup(child, 'SIGTERM');
  await Promise.race([exited, sleep(5000)]);
  killGroup(child, 'SIGKILL');
}

async function build(env) {
  const child = runNext(['build'], env);
  const code = await new Promise((resolve, reject) => {
    child.on('exit', resolve);
    child.on('error', reject);
  });
  check(code === 0, `next build exited with ${code}`);
}

async function startWeb(port, env) {
  const child = runNext(['start', '-p', String(port)], env);
  await until(
    async () => {
      check(children.has(child), 'next start exited early');
      return fetch(`http://localhost:${port}/sw.js`).then(
        (response) => response.ok,
        () => false,
      );
    },
    'next start to answer',
    60_000,
  );
  return child;
}

// ---- The check

async function main() {
  // The web app's own @playwright/test, unless PLAYWRIGHT_MODULE names another copy.
  const playwrightPath = process.env.PLAYWRIGHT_MODULE;
  const { chromium } = playwrightPath
    ? await import(pathToFileURL(path.resolve(playwrightPath)).href)
    : await import('@playwright/test');

  const out = process.env.OFFLINE_CHECK_OUT
    ? path.resolve(process.env.OFFLINE_CHECK_OUT)
    : mkdtempSync(path.join(tmpdir(), 'offline-check-shots-'));
  mkdirSync(out, { recursive: true });
  const profile = mkdtempSync(path.join(tmpdir(), 'offline-check-profile-'));

  const apiPort = await freePort();
  const webPort = await freePort();
  const origin = `http://localhost:${webPort}`;
  const env = {
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_API_URL: `http://localhost:${apiPort}${API_PREFIX}`,
    NEXT_PUBLIC_SITE_URL: origin,
    API_URL: '',
    // Nothing may leave this machine.
    NEXT_PUBLIC_SENTRY_DSN: '',
    NEXT_PUBLIC_POSTHOG_TOKEN: '',
    SENTRY_AUTH_TOKEN: '',
  };

  let web = null;
  let context = null;
  const problems = [];

  const goOnline = async () => {
    await startApi(apiPort);
    web = await startWeb(webPort, env);
  };
  const goOffline = async () => {
    await stopChild(web);
    await stopApi();
    const reachable = await fetch(`${origin}/sw.js`).then(
      () => true,
      () => false,
    );
    check(!reachable, 'the web server is still answering');
  };

  /** Opens the browser with the same profile, as after closing the app. */
  const launch = async ({ online }) => {
    context = await chromium.launchPersistentContext(profile, {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      locale: 'en-US',
    });
    context.setDefaultTimeout(WAIT_MS);
    if (!online) {
      await context.addInitScript(() => {
        Object.defineProperty(window.navigator, 'onLine', { get: () => false });
      });
    }
    const page = context.pages()[0] ?? (await context.newPage());
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
    if (!online) {
      page.on('requestfailed', (request) => {
        const needed = ['script', 'stylesheet', 'font', 'image'].includes(request.resourceType());
        const reason = request.failure()?.errorText ?? '';
        if (needed && !reason.includes('ERR_ABORTED')) {
          problems.push(`failed ${request.resourceType()}: ${request.url()} (${reason})`);
        }
      });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.clearBrowserCache');
    }
    return page;
  };
  const close = async () => {
    await context?.close();
    context = null;
  };

  const step = async (name, run) => {
    problems.length = 0;
    await run();
    check(problems.length === 0, `${name}:\n  ${problems.join('\n  ')}`);
    console.log(`ok - ${name}`);
  };

  const byId = (page, id) => page.locator(`[data-testid="${id}"]`);
  const waitForNotice = (page, start) =>
    until(
      async () =>
        (await byId(page, 'saved-list-notice').count()) === 1 &&
        (await byId(page, 'saved-list-notice').innerText()).trim().startsWith(start),
      `the line "${start}…" on ${page.url()}`,
    );
  const waitForWaitingLine = (page) =>
    until(
      async () =>
        (await byId(page, 'waiting-marks').count()) === 1 &&
        (await byId(page, 'waiting-marks').innerText()).trim() === ONE_WAITING,
      `the line "${ONE_WAITING}" on ${page.url()}`,
    );
  /** The marked coin is the only one of its year. */
  const checkMarkedIsGone = async (page) => {
    await waitForRows(page);
    const rows = byId(page, 'want-list-row');
    check((await rows.count()) === 2, `${await rows.count()} rows, not 2, on ${page.url()}`);
    const marked = page.locator(`[data-testid="want-list-row"][data-year="${MARKED.year}"]`);
    check((await marked.count()) === 0, `the marked coin is still listed on ${page.url()}`);
  };
  const waitForRows = (page) => byId(page, 'want-list-row').first().waitFor();
  const shellPaths = (page) =>
    page.evaluate(async () => {
      const cache = await caches.open('ccc-shells-v1');
      return (await cache.keys()).map((request) => new URL(request.url).pathname).sort();
    });
  const openAccountMenu = async (page) => {
    await byId(page, 'site-nav-account-trigger').click();
    await byId(page, 'site-nav-account-menu').waitFor();
  };
  const checkLooks = async (page) => {
    const looks = await page.evaluate(async () => {
      await document.fonts.ready;
      // next/font's "<family> Fallback" faces point at fonts on the computer (local(Arial),
      // local(Times New Roman)) only to size text while the web font loads. Linux runners don't
      // have those fonts, so the faces fail there; they are never downloaded, online or offline.
      const fonts = [...document.fonts].filter((font) => !font.family.endsWith(' Fallback'));
      const logo = document.querySelector('[data-testid="site-nav-brand"] img');
      return {
        loaded: fonts.filter((font) => font.status === 'loaded').length,
        broken: fonts.filter((font) => font.status === 'error').length,
        logoWidth: logo?.naturalWidth ?? 0,
        fonts: fonts.map((font) => `${font.family} ${font.weight} ${font.style}: ${font.status}`),
      };
    });
    check(
      looks.loaded > 0 && looks.broken === 0,
      [`fonts not loaded on ${page.url()}`, ...looks.fonts, ...problems].join('\n  '),
    );
    check(looks.logoWidth > 0, `logo not drawn on ${page.url()}`);
  };
  const screenshots = async (page, name) => {
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({ path: path.join(out, `${name}-${colorScheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
  };
  /** Client-side navigation: these requests never ask for the page's HTML. */
  const push = (page, to) => page.evaluate((url) => window.next.router.push(url), to);

  try {
    await build(env);
    await goOnline();

    await step('1. sign in and open both lists through the client router', async () => {
      const page = await launch({ online: true });
      await page.goto(`${origin}/login`);
      await page.locator('#email').fill('offline-check@example.com');
      await page.locator('#password').fill('offline-check-1');
      await byId(page, 'login-submit').click();
      await page.waitForURL('**/dashboard');
      // A full page load would drop this mark.
      await page.evaluate(() => {
        window.sameDocument = true;
      });
      await page.locator('a[href="/want-list"]:visible').first().click();
      await page.waitForURL('**/want-list');
      await waitForRows(page);
      await push(page, SET_PATH);
      await page.waitForURL(`**${SET_PATH}`);
      await waitForRows(page);
      check(
        await page.evaluate(() => window.sameDocument === true),
        'a list was opened by a full page load',
      );
      check((await byId(page, 'saved-list-notice').count()) === 0, 'a status line is shown online');
      const expected = ['/offline', ...LIST_PATHS].sort().join();
      await until(
        async () => (await shellPaths(page)).join() === expected,
        'the pages to be stored',
      );
      await close();
    });

    await goOffline();

    await step('2. relaunch offline and read both lists', async () => {
      const page = await launch({ online: false });
      await page.goto(`${origin}/`);
      await page.waitForURL('**/offline');
      await byId(page, 'offline-list').waitFor();
      const links = byId(page, 'offline-list-link');
      const hrefs = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      check(hrefs.join() === LIST_PATHS.join(), `/offline lists ${hrefs.join(', ') || 'nothing'}`);
      await checkLooks(page);
      await screenshots(page, 'offline');
      for (const [index, name] of ['want-list', 'set-missing'].entries()) {
        await page.goto(`${origin}/offline`);
        await links.nth(index).click();
        await page.waitForURL(`**${LIST_PATHS[index]}`);
        await waitForRows(page);
        await waitForNotice(page, OFFLINE_NOTICE);
        check((await byId(page, 'want-list-row').count()) === 3, `wrong rows on ${page.url()}`);
        await checkLooks(page);
        await screenshots(page, name);
      }
      const name = await byId(page, 'set-missing-set-name').innerText();
      check(name.includes(SET_NAME), `the saved set is called "${name}"`);
    });

    await step('3. switch to Spanish offline', async () => {
      const page = context.pages()[0];
      await openAccountMenu(page);
      await byId(page, 'site-nav-account-language-es').click();
      await page.goto(`${origin}/want-list`);
      await waitForNotice(page, SPANISH_NOTICE);
      await waitForRows(page);
      await openAccountMenu(page);
      await byId(page, 'site-nav-account-language-en').click();
      await waitForNotice(page, OFFLINE_NOTICE);
      await close();
    });

    await step('4. mark a coin offline, then close and reopen the app', async () => {
      let page = await launch({ online: false });
      await page.goto(`${origin}${SET_PATH}`);
      await waitForNotice(page, OFFLINE_NOTICE);
      await waitForRows(page);
      await byId(page, 'set-missing-mark-coins').click();
      await byId(page, 'want-list-mark-button').first().waitFor();
      await screenshots(page, 'mark-mode');
      await page
        .locator(`[data-testid="want-list-mark-button"][data-coin-id="${MARKED.id}"]`)
        .click();
      await waitForWaitingLine(page);
      await checkMarkedIsGone(page);
      // Its undo toast is still open, so the mark is still held by this page.
      check((await byId(page, 'undo-toast').count()) === 1, 'no undo toast');
      await close();

      page = await launch({ online: false });
      for (const listPath of LIST_PATHS) {
        await page.goto(`${origin}${listPath}`);
        await waitForNotice(page, OFFLINE_NOTICE);
        await waitForWaitingLine(page);
        await checkMarkedIsGone(page);
      }
      await page.goto(`${origin}/offline`);
      await waitForWaitingLine(page);
      check(api.patches.length === 0, 'the server got the coin too early');
      await close();
    });

    await step('5. reconnect and send the marked coin once', async () => {
      await goOnline();
      const page = await launch({ online: true });
      await page.goto(`${origin}/want-list`);
      await until(() => api.patches.length > 0, 'the marked coin to be sent');
      await byId(page, 'waiting-marks').waitFor({ state: 'detached' });
      // Time for a second request, and for the refreshed list.
      await sleep(1500);
      const expected = JSON.stringify([{ coinIds: [MARKED.id], owned: true }]);
      const got = JSON.stringify(api.patches);
      check(got === expected, `the server got ${got}, not ${expected}`);
      await checkMarkedIsGone(page);
      await close();
    });

    await step('6. online with a failing, then a slow server', async () => {
      const page = await launch({ online: true });
      api.mode = 'error';
      await page.goto(`${origin}/want-list`);
      await waitForNotice(page, NOT_REFRESHED_NOTICE);
      await waitForRows(page);
      api.mode = 'slow';
      await page.reload();
      await waitForNotice(page, NOT_REFRESHED_NOTICE);
      await byId(page, 'saved-list-notice').waitFor({ state: 'detached' });
      await waitForRows(page);
      api.mode = 'ok';
    });

    await step('7. the manifest and its icons', async () => {
      const page = context.pages()[0];
      const manifest = await page.evaluate(async () => {
        const link = document.querySelector('link[rel="manifest"]');
        return link ? (await fetch(link.href)).json() : null;
      });
      check(manifest, 'no manifest link');
      const fields = {
        name: 'Coin Collector Companion',
        start_url: '/',
        scope: '/',
        display: 'standalone',
      };
      for (const [key, value] of Object.entries(fields)) {
        check(manifest[key] === value, `manifest ${key} is ${manifest[key]}`);
      }
      check(manifest.icons?.length === 3, 'the manifest needs three icons');
      check(
        manifest.icons.some((icon) => icon.purpose === 'maskable'),
        'no maskable icon',
      );
      for (const icon of manifest.icons) {
        const size = await page.evaluate(async (src) => {
          const image = document.createElement('img');
          image.src = src;
          await image.decode();
          return `${image.naturalWidth}x${image.naturalHeight}`;
        }, icon.src);
        check(size === icon.sizes, `${icon.src} is ${size}, not ${icon.sizes}`);
      }
      await close();
    });

    await goOffline();

    await step('8. sign out offline, then tell the server when back online', async () => {
      check(api.logouts === 0, 'the server got a logout too early');
      let page = await launch({ online: false });
      await page.goto(`${origin}/want-list`);
      await waitForNotice(page, OFFLINE_NOTICE);
      await openAccountMenu(page);
      await byId(page, 'site-nav-logout').click();
      await page.waitForURL('**/offline');
      await byId(page, 'offline-list-empty').waitFor();
      const left = await page.evaluate(() =>
        Object.keys(localStorage).filter(
          (key) =>
            key.startsWith('ccc-saved-list:') ||
            key.startsWith('ccc-pending-owned:') ||
            key === 'ccc-auth-token',
        ),
      );
      check(left.length === 0, `still on the device: ${left.join(', ')}`);
      await until(
        async () => (await shellPaths(page)).join() === '/offline',
        'the stored pages to go',
      );
      await close();

      await goOnline();
      page = await launch({ online: true });
      await page.goto(`${origin}/`);
      await until(() => api.logouts > 0, 'the pending logout');
      await sleep(1000);
      check(api.logouts === 1, `the server got ${api.logouts} logouts`);
      await close();
    });

    console.log(`All steps passed. Screenshots: ${out}`);
  } finally {
    await close().catch(() => {});
    if (web) await stopChild(web);
    await stopApi();
    rmSync(profile, { recursive: true, force: true });
  }
}

process.on('exit', () => {
  for (const child of children) killGroup(child, 'SIGKILL');
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`FAILED - ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  },
);
