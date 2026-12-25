/**
 * Tests for: lib/analytics (privacy-friendly PostHog analytics, growth backlog 0.6)
 * Contract source: runs/run_20261120_225014/plan.md § Interface Contract → Module: analytics
 *                   runs/run_20261123_220432/plan.md § Interface Contract → Type: AnalyticsEvents['catalog_no_results']
 *                   runs/run_20261202_211025/plan.md § Interface Contract → Analytics: analytics.ts
 *                   runs/run_20261211_063437/plan.md § AnalyticsEvents['collection_import_confirmed']
 *                   runs/run_20261219_180632/plan.md § Interface Contract → Analytics (stats_viewed)
 * Covers criteria: #4, #5, #6, #7, #9 (first touch), #13 (from prd.md), and #1 of run_20261123_220432,
 *                  #22 of run_20261202_211025 (user_signed_up carries method), #26 of run_20261211_063437,
 *                  #3 of run_20261219_180632 (stats_viewed carries no properties)
 *
 * CONTRACT_GAP: none.
 *
 * The module keeps state (client, initStarted, firstTouch), so every test loads a fresh copy with
 * vi.resetModules() and imports posthog-js after the reset, which gives the same mocked instance the
 * module's dynamic import resolves to.
 *
 * run_20261202_211025: user_signed_up now requires method: 'password' | 'google', so every
 * track('user_signed_up', ...) call below adds method (an expected change); a typing test and a
 * capture test for the new property are added. Everything else is unchanged.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('posthog-js', () => ({
  default: { init: vi.fn(), capture: vi.fn() },
}));

async function load() {
  vi.resetModules();
  const posthog = (await import('posthog-js')).default;
  const mod = await import('@/lib/analytics');
  return { mod, posthog };
}

function eventWith(properties: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { uuid: 'u-1', event: '$pageview', properties, ...extra } as never;
}

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('analyticsRegion', () => {
  it.each([undefined, '', 'US', 'us', 'xx', 'usa'])('falls back to us for %j', async (raw) => {
    const { mod } = await load();

    expect(mod.analyticsRegion(raw)).toBe('us');
  });

  it.each(['eu', ' EU ', 'Eu'])('returns eu for %j', async (raw) => {
    const { mod } = await load();

    expect(mod.analyticsRegion(raw)).toBe('eu');
  });
});

describe('buildAnalyticsConfig', () => {
  it('pins the privacy options for eu', async () => {
    const { mod } = await load();

    const config = mod.buildAnalyticsConfig('eu');

    expect(config).toEqual(
      expect.objectContaining({
        api_host: '/relay',
        ui_host: 'https://eu.posthog.com',
        defaults: '2026-08-30',
        cookieless_mode: 'always',
        person_profiles: 'never',
        autocapture: false,
        disable_session_recording: true,
        before_send: mod.beforeSend,
      }),
    );
  });

  it('switches only the ui host for us', async () => {
    const { mod } = await load();

    const eu = mod.buildAnalyticsConfig('eu');
    const us = mod.buildAnalyticsConfig('us');

    expect(us.ui_host).toBe('https://us.posthog.com');
    expect(eu.ui_host).not.toBe(us.ui_host);
    expect(us.api_host).toBe('/relay');
    expect(us.cookieless_mode).toBe('always');
  });

  it('exports the defaults date and the allowed query keys', async () => {
    const { mod } = await load();

    expect(mod.POSTHOG_DEFAULTS).toBe('2026-08-30');
    expect([...mod.ALLOWED_QUERY_KEYS]).toEqual(['utm_source', 'utm_medium', 'utm_campaign', 'ref']);
  });
});

describe('stripUrlQuery', () => {
  it('drops the token from an absolute URL', async () => {
    const { mod } = await load();

    expect(mod.stripUrlQuery('https://example.com/reset-password?token=abc')).toBe(
      'https://example.com/reset-password',
    );
  });

  it('keeps allow-listed keys on a path and drops other keys and the fragment', async () => {
    const { mod } = await load();

    expect(mod.stripUrlQuery('/catalog?q=lincoln&utm_source=reddit&ref=fb#x')).toBe(
      '/catalog?utm_source=reddit&ref=fb',
    );
  });

  it('keeps all four allowed keys in their original order', async () => {
    const { mod } = await load();

    expect(
      mod.stripUrlQuery('https://example.com/?utm_source=a&utm_medium=b&utm_campaign=c&ref=d&token=t'),
    ).toBe('https://example.com/?utm_source=a&utm_medium=b&utm_campaign=c&ref=d');
  });

  it('returns no question mark when nothing allowed is left, and drops search text', async () => {
    const { mod } = await load();

    const stripped = mod.stripUrlQuery('https://example.com/catalog?q=1909+VDB&page=2#top');

    expect(stripped).toBe('https://example.com/catalog');
    expect(stripped).not.toContain('?');
    expect(stripped).not.toContain('VDB');
  });

  it('leaves a clean path and other strings unchanged', async () => {
    const { mod } = await load();

    expect(mod.stripUrlQuery('/glossary')).toBe('/glossary');
    expect(mod.stripUrlQuery('$direct')).toBe('$direct');
    expect(mod.stripUrlQuery('bulk')).toBe('bulk');
  });

  it('drops the returnTo and new keys of the Google /auth/callback URL', async () => {
    const { mod } = await load();

    expect(mod.stripUrlQuery('https://example.com/auth/callback?returnTo=%2Fsets&new=1')).toBe(
      'https://example.com/auth/callback',
    );
  });

  it('drops the section key of the stats page URL', async () => {
    const { mod } = await load();

    expect(mod.stripUrlQuery('https://example.com/dashboard/stats?section=spending')).toBe(
      'https://example.com/dashboard/stats',
    );
  });
});

describe('beforeSend', () => {
  it('passes null through', async () => {
    const { mod } = await load();

    expect(mod.beforeSend(null)).toBeNull();
  });

  it('strips the query from every URL-like property and keeps the rest untouched', async () => {
    const { mod } = await load();
    const input = eventWith(
      {
        $current_url: 'https://example.com/reset-password?token=abc',
        $referrer: 'https://news.example.org/post?q=secret&utm_source=hn',
        $pathname: '/catalog?q=lincoln',
        $initial_current_url: 'https://example.com/?utm_campaign=launch&email=a%40b.c',
        $host: 'example.com',
        coin_count: 3,
        via: 'bulk',
      },
      { $set_once: { $initial_referrer: 'https://news.example.org/?q=x&ref=r' } },
    );

    const result = mod.beforeSend(input);

    expect(result).not.toBeNull();
    expect(result?.properties).toEqual({
      $current_url: 'https://example.com/reset-password',
      $referrer: 'https://news.example.org/post?utm_source=hn',
      $pathname: '/catalog',
      $initial_current_url: 'https://example.com/?utm_campaign=launch',
      $host: 'example.com',
      coin_count: 3,
      via: 'bulk',
    });
    expect(result?.$set_once).toEqual({ $initial_referrer: 'https://news.example.org/?ref=r' });
    expect(result?.event).toBe('$pageview');
  });

  it('strips URL values in $set too, and does not touch events without them', async () => {
    const { mod } = await load();

    const withSet = mod.beforeSend(
      eventWith({ $current_url: '/a?x=1' }, { $set: { $current_url: 'https://example.com/b?token=t' } }),
    );
    const plain = mod.beforeSend(eventWith({ format: 'csv', scope: 'all' }));

    expect(withSet?.$set).toEqual({ $current_url: 'https://example.com/b' });
    expect(plain?.properties).toEqual({ format: 'csv', scope: 'all' });
  });

  it('does not mutate the event it was given', async () => {
    const { mod } = await load();
    const properties = { $current_url: 'https://example.com/x?token=abc' };

    mod.beforeSend(eventWith(properties));

    expect(properties.$current_url).toBe('https://example.com/x?token=abc');
  });
});

describe('initAnalytics: off without a token', () => {
  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('never inits or captures when the token is %s', async (_label, value) => {
    if (value === undefined) delete process.env.NEXT_PUBLIC_POSTHOG_TOKEN;
    else vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', value);
    const { mod, posthog } = await load();

    await mod.initAnalytics();
    mod.track('set_created', { method: 'blank', coin_count: 0 });

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('stays off in development without a token', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', '');
    const { mod, posthog } = await load();

    await mod.initAnalytics();
    mod.track('user_signed_up', { channel: 'direct', method: 'password' });

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('track is a no-op before any init', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', 'phc_test');
    const { mod, posthog } = await load();

    mod.track('set_created', { method: 'blank', coin_count: 0 });

    expect(posthog.capture).not.toHaveBeenCalled();
  });
});

describe('initAnalytics: on with a token', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', 'phc_test');
  });

  it('inits once with the privacy options, and a second call does not init again', async () => {
    const { mod, posthog } = await load();

    await mod.initAnalytics();
    await mod.initAnalytics();

    expect(posthog.init).toHaveBeenCalledTimes(1);
    expect(posthog.init).toHaveBeenCalledWith(
      'phc_test',
      expect.objectContaining({
        api_host: '/relay',
        ui_host: 'https://us.posthog.com',
        defaults: '2026-08-30',
        cookieless_mode: 'always',
        person_profiles: 'never',
        autocapture: false,
        disable_session_recording: true,
        before_send: mod.beforeSend,
      }),
    );
  });

  it('uses the eu ui host when the region is eu, and us for an unknown region', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_REGION', 'eu');
    const eu = await load();
    await eu.mod.initAnalytics();
    expect(vi.mocked(eu.posthog.init).mock.calls[0][1]).toEqual(
      expect.objectContaining({ ui_host: 'https://eu.posthog.com' }),
    );

    vi.stubEnv('NEXT_PUBLIC_POSTHOG_REGION', 'mars');
    const other = await load();
    await other.mod.initAnalytics();
    // The posthog-js mock is a single cached instance across resetModules, so the second init is the last call.
    expect(vi.mocked(other.posthog.init)).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ ui_host: 'https://us.posthog.com' }),
    );
  });

  it('track captures the event name and the exact properties after init', async () => {
    const { mod, posthog } = await load();
    await mod.initAnalytics();

    mod.track('set_created', { method: 'blank', coin_count: 0 });
    mod.track('coins_marked_owned', { via: 'bulk', count: 7 });

    expect(posthog.capture).toHaveBeenCalledTimes(2);
    expect(posthog.capture).toHaveBeenNthCalledWith(1, 'set_created', { method: 'blank', coin_count: 0 });
    expect(posthog.capture).toHaveBeenNthCalledWith(2, 'coins_marked_owned', { via: 'bulk', count: 7 });
  });

  it('track captures stats_viewed with an empty property object', async () => {
    const { mod, posthog } = await load();
    await mod.initAnalytics();

    mod.track('stats_viewed', {});

    expect(posthog.capture).toHaveBeenCalledTimes(1);
    expect(posthog.capture).toHaveBeenCalledWith('stats_viewed', {});
  });

  it('track captures user_signed_up with the exact channel and method', async () => {
    const { mod, posthog } = await load();
    await mod.initAnalytics();

    mod.track('user_signed_up', { channel: 'reddit', method: 'google' });
    mod.track('user_signed_up', { channel: 'direct', method: 'password' });

    expect(posthog.capture).toHaveBeenNthCalledWith(1, 'user_signed_up', { channel: 'reddit', method: 'google' });
    expect(posthog.capture).toHaveBeenNthCalledWith(2, 'user_signed_up', { channel: 'direct', method: 'password' });
  });

  it('swallows an init failure: no throw, and track stays a no-op', async () => {
    const { mod, posthog } = await load();
    vi.mocked(posthog.init).mockImplementationOnce(() => {
      throw new Error('init blew up');
    });

    await expect(mod.initAnalytics()).resolves.toBeUndefined();
    expect(() => mod.track('user_signed_up', { channel: 'direct', method: 'password' })).not.toThrow();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('swallows a capture failure', async () => {
    const { mod, posthog } = await load();
    await mod.initAnalytics();
    vi.mocked(posthog.capture).mockImplementationOnce(() => {
      throw new Error('capture blew up');
    });

    expect(() => mod.track('user_signed_up', { channel: 'direct', method: 'password' })).not.toThrow();
  });

  it('writes nothing to cookies, localStorage or sessionStorage', async () => {
    window.history.replaceState({}, '', '/?utm_source=twitter');
    const { mod } = await load();

    await mod.initAnalytics();
    mod.track('user_signed_up', { channel: mod.getFirstTouchChannel(), method: 'google' });

    expect(document.cookie).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('event typing', () => {
  it('rejects unlisted events and extra properties at compile time', async () => {
    const { mod } = await load();

    // @ts-expect-error unknown_event is not in AnalyticsEvents
    mod.track('unknown_event', {});
    // @ts-expect-error name is not a property of set_created
    mod.track('set_created', { method: 'blank', coin_count: 1, name: 'x' });

    expect(true).toBe(true);
  });

  it('stats_viewed takes no properties at all (run_20261219_180632)', async () => {
    const { mod } = await load();

    mod.track('stats_viewed', {});
    // @ts-expect-error stats_viewed carries no numbers, so coins is not allowed
    mod.track('stats_viewed', { coins: 12 });
    // @ts-expect-error properties are required, even if empty
    mod.track('stats_viewed');

    expect(true).toBe(true);
  });

  it('user_signed_up method is a closed union of password and google (run_20261202_211025)', async () => {
    const { mod } = await load();

    mod.track('user_signed_up', { channel: 'direct', method: 'password' });
    mod.track('user_signed_up', { channel: 'direct', method: 'google' });
    // @ts-expect-error github is not in the method union
    mod.track('user_signed_up', { channel: 'direct', method: 'github' });
    // @ts-expect-error method is required
    mod.track('user_signed_up', { channel: 'direct' });
    // @ts-expect-error email is not a property of user_signed_up
    mod.track('user_signed_up', { channel: 'direct', method: 'google', email: 'a@example.com' });

    expect(true).toBe(true);
  });

  it('accepts catalog_no_results with its five properties and rejects extras or numbers (run_20261123_220432)', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', 'phc_test');
    const { mod, posthog } = await load();
    await mod.initAnalytics();

    mod.track('catalog_no_results', { country: null, denomination: null, year_from: null, year_to: null, name: 'x' });
    // @ts-expect-error hide_owned is not a property of catalog_no_results
    mod.track('catalog_no_results', { country: null, denomination: null, year_from: null, year_to: null, name: null, hide_owned: true });
    // @ts-expect-error year_from is a string or null, not a number
    mod.track('catalog_no_results', { country: null, denomination: null, year_from: 1900, year_to: null, name: null });

    expect(posthog.capture).toHaveBeenNthCalledWith(1, 'catalog_no_results', {
      country: null,
      denomination: null,
      year_from: null,
      year_to: null,
      name: 'x',
    });
  });

  it('accepts collection_import_confirmed with counts and country names only (run_20261211_063437)', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', 'phc_test');
    const { mod, posthog } = await load();
    await mod.initAnalytics();
    const counts = { matched: 2, submitted: 3, unmatched: 4, skipped: 1, countries: ['Canada'], source: 'colnect' as const };

    mod.track('collection_import_confirmed', counts);
    // @ts-expect-error file_name is not a property of collection_import_confirmed
    mod.track('collection_import_confirmed', { ...counts, countries: [], file_name: 'a.csv' });
    // @ts-expect-error countries is required
    mod.track('collection_import_confirmed', { matched: 0, submitted: 0, unmatched: 0, skipped: 0, source: 'ucoin' });

    expect(posthog.capture).toHaveBeenNthCalledWith(1, 'collection_import_confirmed', counts);
  });

  it('requires a source from the four import sources (run_20261225_123215)', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_TOKEN', 'phc_test');
    const { mod, posthog } = await load();
    await mod.initAnalytics();
    const counts = { matched: 1, submitted: 0, unmatched: 0, skipped: 0, countries: [] };

    mod.track('collection_import_confirmed', { ...counts, source: 'openNumismat' });
    // @ts-expect-error source is required
    mod.track('collection_import_confirmed', counts);
    // @ts-expect-error numista is not an import source
    mod.track('collection_import_confirmed', { ...counts, source: 'numista' });

    expect(vi.mocked(posthog.capture)).toHaveBeenCalledWith('collection_import_confirmed', {
      ...counts,
      source: 'openNumismat',
    });
  });
});

describe('first-touch channel', () => {
  it('defaults to direct when nothing was captured', async () => {
    const { mod } = await load();

    expect(mod.getFirstTouchChannel()).toBe('direct');
  });

  it('prefers utm_source over ref, lowercased and trimmed', async () => {
    const { mod } = await load();

    mod.captureFirstTouch('?utm_source=Reddit&ref=x');

    expect(mod.getFirstTouchChannel()).toBe('reddit');
  });

  it('falls back to ref when there is no utm_source', async () => {
    const { mod } = await load();

    mod.captureFirstTouch('?ref=newsletter');

    expect(mod.getFirstTouchChannel()).toBe('newsletter');
  });

  it('never overwrites the first value', async () => {
    const { mod } = await load();

    mod.captureFirstTouch('?utm_source=reddit');
    mod.captureFirstTouch('?utm_source=other');

    expect(mod.getFirstTouchChannel()).toBe('reddit');
  });

  it('ignores an empty value, so a later real one still counts', async () => {
    const { mod } = await load();

    mod.captureFirstTouch('?utm_source=%20%20');
    expect(mod.getFirstTouchChannel()).toBe('direct');
    mod.captureFirstTouch('?ref=friend');

    expect(mod.getFirstTouchChannel()).toBe('friend');
  });

  it('cuts the value to 64 characters', async () => {
    const { mod } = await load();

    mod.captureFirstTouch(`?utm_source=${'a'.repeat(100)}`);

    expect(mod.getFirstTouchChannel()).toBe('a'.repeat(64));
  });

  it('a fresh module starts over, so a new tab has its own channel', async () => {
    const first = await load();
    first.mod.captureFirstTouch('?utm_source=reddit');

    const second = await load();

    expect(second.mod.getFirstTouchChannel()).toBe('direct');
  });

  it('initAnalytics reads the URL of the tab even without a token', async () => {
    delete process.env.NEXT_PUBLIC_POSTHOG_TOKEN;
    window.history.replaceState({}, '', '/?utm_source=twitter');
    const { mod, posthog } = await load();

    await mod.initAnalytics();

    expect(mod.getFirstTouchChannel()).toBe('twitter');
    expect(posthog.init).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
