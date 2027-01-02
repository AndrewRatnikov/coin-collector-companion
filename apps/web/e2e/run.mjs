/**
 * `pnpm test:browser`: runs the Playwright browser tests against the real web app, the real API
 * and a throwaway Postgres, all on this machine.
 *
 *   BROWSER_TEST_DATABASE_URL=postgresql://test:test@localhost:5432/ccc_browser_test pnpm test:browser
 *
 * Steps: check the database URL, prepare the database (migrations, a few catalog fixtures and
 * checklist templates), build the shared package, the API and the web app, start the API on
 * :4000 and the web app on :3000 (production builds), run Playwright, stop everything.
 *
 * Arguments after `--` go to `playwright test`, e.g. `pnpm test:browser -- --grep "main loop"`.
 * BROWSER_TEST_SKIP_BUILD=1 reuses the last builds (only safe after a run of this command, since
 * the web build has the API address built in).
 *
 * Safety: BROWSER_TEST_DATABASE_URL is the only database setting read. It must point at localhost
 * and name a database containing "browser_test" (database-guard.mjs), and it is passed to every
 * step as DATABASE_URL, which wins over apps/api/.env. Every setting that would reach a service
 * on the internet (email, Google, metals.dev, Sentry, PostHog, R2, cache refresh) is passed empty
 * for the same reason, and the API runs from an empty folder so no .env file is read at all.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBrowserTestDatabaseUrl } from './support/database-guard.mjs';

const E2E_DIR = fileURLToPath(new URL('.', import.meta.url));
const WEB_DIR = path.resolve(E2E_DIR, '..');
const ROOT = path.resolve(WEB_DIR, '../..');
const API_DIR = path.join(ROOT, 'apps/api');
const IMPORT_DIR = path.join(ROOT, 'scripts/import-catalog');
const OUTPUT_DIR = path.join(WEB_DIR, 'e2e-output');
const API_CWD = path.join(OUTPUT_DIR, 'api-cwd');

const WEB_PORT = 3000;
const API_PORT = 4000;
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}/api/v1`;

/** Only what the tests use. Keep in step with e2e/support/data.ts. */
const FIXTURES = [
  'us-cents-lincoln-bicentennial.json',
  'us-cents-lincoln-wheat.json',
  'ukraine-10-hryvnias.json',
  'ukraine-5-hryvnias.json',
];
// The wheat cents checklist is the one the front-page sample's sign-up link starts.
const TEMPLATES = ['lincoln-bicentennial-cents.v1.json', 'lincoln-wheat-cents.v2.json'];

/** Empty values win over apps/api/.env and apps/web/.env, so nothing can reach the internet. */
const NO_OUTSIDE_SERVICES = {
  RESEND_API_KEY: '',
  EMAIL_FROM: '',
  EMAIL_LOG_RESET_LINKS: '',
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  GOOGLE_REDIRECT_URI: '',
  METALS_DEV_API_KEY: '',
  SENTRY_DSN: '',
  SENTRY_AUTH_TOKEN: '',
  NEXT_PUBLIC_SENTRY_DSN: '',
  NEXT_PUBLIC_POSTHOG_TOKEN: '',
  NEXT_PUBLIC_POSTHOG_REGION: '',
  NEXT_PUBLIC_GOOGLE_LOGIN: '',
  R2_ACCOUNT_ID: '',
  R2_ACCESS_KEY_ID: '',
  R2_SECRET_ACCESS_KEY: '',
  R2_BUCKET: '',
  R2_PUBLIC_BASE_URL: '',
  CACHE_REFRESH_SECRET: '',
  CACHE_REFRESH_API_URL: '',
  CACHE_REFRESH_WEB_URL: '',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => console.log(`\n[test:browser] ${message}`);

const children = new Set();

function killGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    // Already gone.
  }
}

/** Runs a command to the end in its own process group; rejects on a non-zero exit. */
function run(command, args, { cwd = ROOT, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit', detached: true });
    children.add(child);
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      children.delete(child);
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} exited with ${code ?? signal}`));
    });
  });
}

/** Starts a server in its own process group, so its workers stop with it. */
function startServer(name, command, args, { cwd, env }) {
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: true,
  });
  children.add(child);
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) console.error(`[test:browser] ${name} exited early (${code ?? signal})`);
  });
  return child;
}

let stopping = false;

async function stopAll() {
  stopping = true;
  const running = [...children];
  const exited = Promise.all(
    running.map((child) => new Promise((resolve) => child.once('exit', resolve))),
  );
  for (const child of running) killGroup(child, 'SIGTERM');
  await Promise.race([exited, sleep(5000)]);
  for (const child of children) killGroup(child, 'SIGKILL');
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: 'localhost' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(true));
  });
}

async function waitFor(url, child, name, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (!children.has(child)) throw new Error(`${name} exited before answering ${url}`);
    const ok = await fetch(url).then(
      (response) => response.ok,
      () => false,
    );
    if (ok) return;
    if (Date.now() > deadline)
      throw new Error(`${name} did not answer ${url} within ${timeoutMs / 1000} s`);
    await sleep(250);
  }
}

async function main() {
  const check = checkBrowserTestDatabaseUrl(process.env.BROWSER_TEST_DATABASE_URL);
  if (!check.ok) {
    throw new Error(
      `${check.reason}\nThe browser tests write to this database, so it must be a throwaway Postgres on ` +
        'this machine, e.g. postgresql://test:test@localhost:5432/ccc_browser_test. Nothing was run.',
    );
  }
  log(`database: ${check.database} on ${check.host}`);

  for (const port of [WEB_PORT, API_PORT]) {
    if (!(await portIsFree(port))) {
      throw new Error(
        `Port ${port} is already in use. Stop whatever runs there (a dev server?) and try again.`,
      );
    }
  }

  const skipBuild = process.env.BROWSER_TEST_SKIP_BUILD === '1';
  const playwrightArgs = process.argv.slice(2).filter((arg) => arg !== '--');

  const base = {
    ...process.env,
    ...NO_OUTSIDE_SERVICES,
    DATABASE_URL: process.env.BROWSER_TEST_DATABASE_URL.trim(),
    NEXT_TELEMETRY_DISABLED: '1',
  };
  const apiEnv = {
    ...base,
    NODE_ENV: 'production',
    PORT: String(API_PORT),
    JWT_SECRET: 'browser-test-secret-not-for-prod',
    CORS_ORIGIN: WEB_ORIGIN,
    FRONTEND_URL: WEB_ORIGIN,
    // Each test sends its own X-Forwarded-For, so it gets its own rate-limit counters.
    TRUST_PROXY_HOPS: '1',
    PUBLIC_CACHE: '',
  };
  const webEnv = {
    ...base,
    NEXT_PUBLIC_API_URL: API_URL,
    API_URL,
    NEXT_PUBLIC_SITE_URL: WEB_ORIGIN,
  };

  if (!skipBuild) {
    log('building the shared package and the Prisma client');
    await run('pnpm', ['--filter', '@coin-collector/shared', 'build'], { env: base });
    await run('pnpm', ['--filter', 'api', 'exec', 'prisma', 'generate'], { env: base });
  }

  // Before the servers start: the API keeps public reads in memory for 24 hours.
  log('preparing the database');
  await run('pnpm', ['--filter', 'api', 'exec', 'prisma', 'migrate', 'deploy'], { env: base });
  await run(
    'pnpm',
    ['run', 'import', ...FIXTURES.map((file) => path.join(IMPORT_DIR, 'fixtures', file))],
    { cwd: IMPORT_DIR, env: base },
  );
  await run(
    'pnpm',
    ['run', 'seed:canonical', ...TEMPLATES.map((file) => path.join(ROOT, 'seed/templates', file))],
    { cwd: API_DIR, env: base },
  );

  if (!skipBuild) {
    log('building the API');
    await run('pnpm', ['--filter', 'api', 'build'], { env: base });
  }

  // The API runs from an empty folder, so neither Nest's ConfigModule nor instrument.ts finds a
  // .env file to load.
  rmSync(API_CWD, { recursive: true, force: true });
  mkdirSync(API_CWD, { recursive: true });
  log(`starting the API on :${API_PORT}`);
  const api = startServer('API', process.execPath, [path.join(API_DIR, 'dist/main.js')], {
    cwd: API_CWD,
    env: apiEnv,
  });
  await waitFor(`${API_URL}/health`, api, 'The API');

  // The web build reads the API while it prerenders pages, so the API is already up. Next's data
  // cache is cleared first: an entry from an earlier run could hold another database's ids.
  rmSync(path.join(WEB_DIR, '.next/cache/fetch-cache'), { recursive: true, force: true });
  if (!skipBuild) {
    log(`building the web app (NEXT_PUBLIC_API_URL=${API_URL})`);
    await run('pnpm', ['--filter', 'web', 'build'], { env: webEnv });
    rmSync(path.join(WEB_DIR, '.next/cache/fetch-cache'), { recursive: true, force: true });
  }

  log(`starting the web app on :${WEB_PORT}`);
  const web = startServer(
    'Web app',
    process.execPath,
    [path.join(WEB_DIR, 'node_modules/next/dist/bin/next'), 'start', '-p', String(WEB_PORT)],
    { cwd: WEB_DIR, env: { ...webEnv, NODE_ENV: 'production' } },
  );
  await waitFor(`${WEB_ORIGIN}/robots.txt`, web, 'The web app');

  log(`running playwright test ${playwrightArgs.join(' ')}`.trimEnd());
  await run(
    'pnpm',
    ['exec', 'playwright', 'test', '--config', 'e2e/playwright.config.ts', ...playwrightArgs],
    {
      cwd: WEB_DIR,
      env: { ...base, BROWSER_TEST_WEB_URL: WEB_ORIGIN, BROWSER_TEST_API_URL: API_URL },
    },
  );
}

process.on('exit', () => {
  for (const child of children) killGroup(child, 'SIGKILL');
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void stopAll().finally(() => process.exit(130));
  });
}

main()
  .then(
    () => 0,
    (error) => {
      console.error(`\n[test:browser] FAILED - ${error instanceof Error ? error.message : error}`);
      return 1;
    },
  )
  .then(async (code) => {
    await stopAll();
    process.exit(code);
  });
