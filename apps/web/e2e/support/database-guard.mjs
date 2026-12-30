/**
 * The browser tests write to the database they are given: they run migrations, import coins,
 * seed checklists and create users. This check makes sure that database is a throwaway one on
 * this machine before anything touches it.
 *
 * Accepted: a postgres:// or postgresql:// URL whose host is exactly `localhost` or `127.0.0.1`
 * and whose database name contains `browser_test`. Query parameters that libpq or node-postgres
 * read as another host or database (`host`, `hostaddr`, `dbname`, `database`, `service`) are
 * refused, since they would win over the parts of the URL checked here.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const OVERRIDING_PARAMS = ['host', 'hostaddr', 'dbname', 'database', 'service'];
export const REQUIRED_NAME_PART = 'browser_test';

/**
 * @param {string | undefined} raw The value of BROWSER_TEST_DATABASE_URL.
 * @returns {{ ok: true, host: string, database: string } | { ok: false, reason: string }}
 *   Never echoes the URL itself, which may hold a password.
 */
export function checkBrowserTestDatabaseUrl(raw) {
  if (raw === undefined || raw.trim() === '') {
    return { ok: false, reason: 'BROWSER_TEST_DATABASE_URL is not set.' };
  }
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, reason: 'BROWSER_TEST_DATABASE_URL is not a valid URL.' };
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    return {
      ok: false,
      reason: `BROWSER_TEST_DATABASE_URL must start with postgresql:// (got ${url.protocol}//).`,
    };
  }
  if (!LOCAL_HOSTS.has(url.hostname)) {
    return {
      ok: false,
      reason: `BROWSER_TEST_DATABASE_URL must point at localhost or 127.0.0.1 (got "${url.hostname}").`,
    };
  }
  const overriding = OVERRIDING_PARAMS.filter((name) => url.searchParams.has(name));
  if (overriding.length > 0) {
    return {
      ok: false,
      reason: `BROWSER_TEST_DATABASE_URL may not set ${overriding.join(', ')} in its query string.`,
    };
  }
  let database;
  try {
    database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } catch {
    return {
      ok: false,
      reason: 'BROWSER_TEST_DATABASE_URL has a database name that cannot be read.',
    };
  }
  if (!database.includes(REQUIRED_NAME_PART)) {
    return {
      ok: false,
      reason: `The database name in BROWSER_TEST_DATABASE_URL must contain "${REQUIRED_NAME_PART}" (got "${database}").`,
    };
  }
  return { ok: true, host: url.hostname, database };
}
