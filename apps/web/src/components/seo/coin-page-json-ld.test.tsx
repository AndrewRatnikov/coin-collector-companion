/**
 * Tests for: CoinPageJsonLd (apps/web/src/components/seo/coin-page-json-ld.tsx)
 * Contract source: runs/run_20261127_133045/plan.md § Interface Contract → Component: CoinPageJsonLd (CREATE)
 *                   runs/run_20261128_165203/plan.md § Interface Contract → Module: catalog-seo (MODIFY)
 *                   runs/run_20261203_215929/plan.md § Interface Contract → SEO (getSeoImage, R8)
 * Covers criteria: #10 (from run_20261127_133045 prd.md); #14 (from run_20261128_165203 prd.md);
 *                  the Thing image follows the shown side's licensed photo (run_20261203_215929)
 *
 * run_20261128_165203: the last breadcrumb and the Thing name are coinPageName(coin), which adds the
 * denomination after the heading when the heading lacks it ("1909-S VDB 1 Cent"). The country crumb keeps
 * the stored value ("USA").
 * run_20261203_215929: makeCoin carries a licensed obverse photo in the per-side fields.
 *
 * CONTRACT_GAPs: none
 */

import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin } from '@coin-collector/shared';
import { CoinPageJsonLd } from '@/components/seo/coin-page-json-ld';
import { buildCoinThingJsonLd, coinBreadcrumb, coinPageName } from '@/lib/catalog-seo';
import { buildBreadcrumbJsonLd } from '@/lib/set-page-seo';

afterEach(() => {
  vi.unstubAllEnvs();
});

const ID = '7e57c011-0000-4000-8000-000000000001';

function makeCoin(overrides: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: ID,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: 'S',
    variety: 'VDB',
    name: 'Lincoln Wheat Cent',
    ...NO_COIN_PHOTOS,
    obverseImageUrl: 'https://upload.wikimedia.org/vdb.jpg',
    obverseImageSource: 'Wikimedia Commons',
    obverseImageLicense: 'CC BY-SA 4.0',
    diameterMm: 19.05,
    weightG: 3.11,
    thicknessMm: null,
    material: 'Bronze',
    mintage: 484000,
    isKeyDate: true,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('CoinPageJsonLd', () => {
  it('renders the BreadcrumbList as one ld+json script', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    const coin = makeCoin();
    render(<CoinPageJsonLd coin={coin} />);

    const script = screen.getByTestId('coin-breadcrumb-json-ld');
    expect(script.tagName).toBe('SCRIPT');
    expect(script).toHaveAttribute('type', 'application/ld+json');
    expect(JSON.parse(script.innerHTML)).toEqual(
      buildBreadcrumbJsonLd(coinBreadcrumb(coin), 'https://site.example'),
    );
    expect(JSON.parse(script.innerHTML)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Catalog', item: 'https://site.example/catalog' },
        { '@type': 'ListItem', position: 2, name: 'USA', item: 'https://site.example/catalog?country=USA' },
        {
          '@type': 'ListItem',
          position: 3,
          name: '1 Cent',
          item: 'https://site.example/catalog?country=USA&denomination=1+Cent',
        },
        { '@type': 'ListItem', position: 4, name: '1909-S VDB 1 Cent', item: `https://site.example/catalog/${ID}` },
      ],
    });
  });

  it('names the last breadcrumb with coinPageName and leaves the denomination out when the heading has it', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    const morgan = makeCoin({
      country: 'USA',
      denomination: 'Dollar',
      year: 1878,
      mintMark: 'CC',
      variety: '',
      name: 'Morgan Dollar',
      isKeyDate: false,
    });
    render(<CoinPageJsonLd coin={morgan} />);

    const breadcrumb = JSON.parse(screen.getByTestId('coin-breadcrumb-json-ld').innerHTML);
    const names = breadcrumb.itemListElement.map((e: { name: string }) => e.name);
    expect(names).toEqual(['Catalog', 'USA', 'Dollar', '1878-CC Morgan Dollar']);
    expect(names.at(-1)).toBe(coinPageName(morgan));
  });

  it('renders the Thing as one ld+json script', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    const coin = makeCoin();
    render(<CoinPageJsonLd coin={coin} />);

    const script = screen.getByTestId('coin-thing-json-ld');
    expect(script.tagName).toBe('SCRIPT');
    expect(script).toHaveAttribute('type', 'application/ld+json');
    const data = JSON.parse(script.innerHTML);
    expect(data).toEqual(buildCoinThingJsonLd(coin, 'https://site.example'));
    expect(data['@type']).toBe('Thing');
    expect(data.name).toBe('1909-S VDB 1 Cent');
    expect(data.url).toBe(`https://site.example/catalog/${ID}`);
    expect(data.image).toBe('https://upload.wikimedia.org/vdb.jpg');
  });

  it('uses the licensed photo of the shown side as the Thing image, and a different shown side gives a different image', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    const both = {
      obverseImageUrl: 'https://upload.wikimedia.org/obv.jpg',
      obverseImageLicense: 'CC BY 4.0',
      reverseImageUrl: 'https://upload.wikimedia.org/rev.jpg',
      reverseImageLicense: 'CC BY 4.0',
    };
    const { unmount } = render(<CoinPageJsonLd coin={makeCoin({ ...both, defaultSide: 'obverse' })} />);
    expect(JSON.parse(screen.getByTestId('coin-thing-json-ld').innerHTML).image).toBe(
      'https://upload.wikimedia.org/obv.jpg',
    );
    unmount();

    render(<CoinPageJsonLd coin={makeCoin({ ...both, defaultSide: 'reverse' })} />);
    expect(JSON.parse(screen.getByTestId('coin-thing-json-ld').innerHTML).image).toBe(
      'https://upload.wikimedia.org/rev.jpg',
    );
  });

  it('names the Thing with coinPageName, which differs per coin', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.example');
    const ukraine = makeCoin({
      country: 'Ukraine',
      denomination: '25 Kopiyok',
      year: 1992,
      mintMark: '',
      variety: '',
      name: 'Ukraine 25 Kopiyok',
      isKeyDate: false,
    });
    render(<CoinPageJsonLd coin={ukraine} />);

    const thing = JSON.parse(screen.getByTestId('coin-thing-json-ld').innerHTML);
    expect(thing.name).toBe(coinPageName(ukraine));
    expect(thing.name).toBe('1992 25 Kopiyok');
    expect(thing.name).not.toBe('1909-S VDB 1 Cent');
  });

  it('follows the coin and the configured origin', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://other.example');
    render(<CoinPageJsonLd coin={makeCoin({ id: 'other-id', country: '', obverseImageLicense: null })} />);

    const breadcrumb = JSON.parse(screen.getByTestId('coin-breadcrumb-json-ld').innerHTML);
    expect(breadcrumb.itemListElement).toHaveLength(2);
    expect(breadcrumb.itemListElement[1].item).toBe('https://other.example/catalog/other-id');
    const thing = JSON.parse(screen.getByTestId('coin-thing-json-ld').innerHTML);
    expect(thing.url).toBe('https://other.example/catalog/other-id');
    expect(thing).not.toHaveProperty('image');
  });

  it('escapes < so a variety cannot close the script tag', () => {
    render(<CoinPageJsonLd coin={makeCoin({ variety: '</script><b>x', isKeyDate: false })} />);

    for (const testId of ['coin-breadcrumb-json-ld', 'coin-thing-json-ld']) {
      expect(screen.getByTestId(testId).innerHTML).not.toContain('<');
    }
    const thing = JSON.parse(screen.getByTestId('coin-thing-json-ld').innerHTML);
    expect(thing.additionalProperty).toContainEqual({ '@type': 'PropertyValue', name: 'Variety', value: '</script><b>x' });
  });

  it('carries no Product, offers, rating or review data', () => {
    render(<CoinPageJsonLd coin={makeCoin()} />);

    const text =
      screen.getByTestId('coin-breadcrumb-json-ld').innerHTML + screen.getByTestId('coin-thing-json-ld').innerHTML;
    expect(text).not.toMatch(/Product|offers|aggregateRating|review/i);
  });
});
