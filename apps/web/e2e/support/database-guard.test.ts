// Runs with the web unit tests (vitest), not with the browser tests.
import { describe, expect, it } from 'vitest';
import { checkBrowserTestDatabaseUrl } from './database-guard.mjs';

describe('checkBrowserTestDatabaseUrl', () => {
  it.each([
    'postgresql://test:test@localhost:5432/ccc_browser_test',
    'postgres://test:test@127.0.0.1:5433/browser_test',
    'postgresql://test@localhost/my_browser_test_db?schema=public',
    '  postgresql://test:test@localhost:5432/ccc_browser_test  ',
  ])('accepts %s', (url) => {
    expect(checkBrowserTestDatabaseUrl(url)).toMatchObject({ ok: true });
  });

  it('reports the host and database it accepted', () => {
    expect(checkBrowserTestDatabaseUrl('postgresql://u:p@localhost:5432/ccc_browser_test')).toEqual(
      {
        ok: true,
        host: 'localhost',
        database: 'ccc_browser_test',
      },
    );
  });

  it.each([
    [undefined, 'not set'],
    ['', 'not set'],
    ['   ', 'not set'],
    ['not a url', 'not a valid URL'],
    ['mysql://u:p@localhost/ccc_browser_test', 'must start with postgresql://'],
    [
      'postgresql://u:p@ep-cool-name.eu-central-1.aws.neon.tech/neondb_browser_test',
      'localhost or 127.0.0.1',
    ],
    ['postgresql://u:p@localhost.example.com/ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql://u:p@127.0.0.2/ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql://u:p@[::1]/ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql://u:p@db/ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql:///ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql://u:p@localhost,prod.example.com/ccc_browser_test', 'localhost or 127.0.0.1'],
    ['postgresql://u:p@localhost:5432/coin_collector_test', 'must contain "browser_test"'],
    ['postgresql://u:p@localhost:5432/', 'must contain "browser_test"'],
    ['postgresql://u:p@localhost:5432/BROWSER_TEST', 'must contain "browser_test"'],
    ['postgresql://u:p@localhost/ccc_browser_test?host=prod.example.com', 'may not set host'],
    ['postgresql://u:p@localhost/ccc_browser_test?hostaddr=10.0.0.1', 'may not set hostaddr'],
    ['postgresql://u:p@localhost/ccc_browser_test?dbname=neondb', 'may not set dbname'],
    ['postgresql://u:p@localhost/ccc_browser_test?database=neondb', 'may not set database'],
    ['postgresql://u:p@localhost/ccc_browser_test?service=prod', 'may not set service'],
    ['postgresql://u:p@localhost/ccc_%E0%A4%A_browser_test', 'cannot be read'],
  ])('refuses %s', (url, reason) => {
    const result = checkBrowserTestDatabaseUrl(url);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.reason).toContain(reason);
  });

  it('never repeats the password in its reason', () => {
    const result = checkBrowserTestDatabaseUrl(
      'postgresql://u:s3cret-pass@prod.example.com/neondb',
    );
    expect(result.ok ? '' : result.reason).not.toContain('s3cret-pass');
  });
});
