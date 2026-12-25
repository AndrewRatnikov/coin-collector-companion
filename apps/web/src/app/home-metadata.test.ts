/**
 * Tests for: the landing page's canonical URL (apps/web/src/app/page.tsx generateMetadata)
 * Contract source: runs/run_20261128_165203/plan.md § Interface Contract → Page: Home (MODIFY) and
 *                  HomePageView (CREATE); Root layout metadata (MODIFY)
 * Covers criteria: #1 (from prd.md)
 *
 * Importing @/app/page loads the client HomePageView, so the same mocks as app/landing-json-ld.test.tsx
 * are needed (next/navigation and the three data hooks). The root layout is imported only to assert it
 * still carries no canonical, so that no other page inherits the landing page's one.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/lib/hooks/use-catalog', () => ({ useCatalog: vi.fn() }));
vi.mock('@/lib/hooks/use-canonical-sets', () => ({ useCanonicalSets: vi.fn() }));
vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSets: vi.fn() }));
vi.mock('next/font/google', () => ({
  Cormorant_Garamond: () => ({ variable: 'a' }),
  IBM_Plex_Sans: () => ({ variable: 'b' }),
  IBM_Plex_Mono: () => ({ variable: 'c' }),
}));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('@/lib/server-home', () => ({ loadHomeInitialData: vi.fn(async () => ({})) }));

import Home, { generateMetadata } from '@/app/page';
import { metadata as layoutMetadata } from '@/app/layout';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('landing page generateMetadata', () => {
  it('returns the absolute canonical for / built from NEXT_PUBLIC_SITE_URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://coincompanion.app');

    const meta = generateMetadata();

    expect(meta.alternates?.canonical).toBe('https://coincompanion.app/');
  });

  it('follows the configured origin', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    expect(generateMetadata().alternates?.canonical).toBe('https://site.example/');

    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://other.example');
    expect(generateMetadata().alternates?.canonical).toBe('https://other.example/');
  });

  it('falls back to localhost when the site URL is unset', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');

    expect(generateMetadata().alternates?.canonical).toBe('http://localhost:3000/');
  });

  it('sets only the canonical, so the title and social tags come from the root layout', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://coincompanion.app');

    const meta = generateMetadata();

    expect(Object.keys(meta)).toEqual(['alternates']);
    expect(meta).not.toHaveProperty('title');
    expect(meta).not.toHaveProperty('openGraph');
    expect(meta).not.toHaveProperty('twitter');
    expect(meta).not.toHaveProperty('robots');
  });

  // Home became async on 2026-12-25: it awaits the landing counts from the server's data cache
  // (ADR 2026-12-25-public-reads-served-from-api-memory). The metadata stays synchronous.
  it('is synchronous (a plain object, not a promise); Home is an async server component', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://coincompanion.app');

    expect(generateMetadata()).not.toBeInstanceOf(Promise);
    expect(typeof Home).toBe('function');
    expect(Home.constructor.name).toBe('AsyncFunction');
  });
});

describe('root layout canonical', () => {
  it('stays canonical-free, so no other page inherits the landing page canonical', () => {
    expect(layoutMetadata.alternates).toBeUndefined();
  });
});
