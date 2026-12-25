/**
 * Tests for: the "Example photo: …" note on the coin page (CoinPlate caption and CoinLightbox),
 * shown when the side in front has a shared design photo of another year or mint mark.
 */

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinPlate } from '@/components/catalog/coin-plate';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import type { Locale } from '@/lib/i18n/types';

function makeCoin(over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'coin-1',
    country: 'USA',
    denomination: 'Dollar',
    year: 1921,
    mintMark: '',
    variety: 'Morgan',
    name: 'Morgan Dollar',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...over,
  };
}

const SHARED = {
  obverseImageUrl: 'https://example.com/1880s-obv.png',
  obverseImageSource: 'Brandon Grossardt',
  obverseImageLicense: 'Public domain',
  reverseImageUrl: 'https://example.com/1880s-rev.png',
  reverseImageSource: 'Brandon Grossardt',
  reverseImageLicense: 'Public domain',
  obverseImageYear: 1880,
  obverseImageMintMark: 'S',
  reverseImageYear: 1880,
  reverseImageMintMark: 'S',
};

function renderPlate(coin: CatalogCoin, locale: Locale = 'en') {
  return render(
    <I18nProvider initialLocale={locale}>
      <CoinPlate coin={coin} owned={false} />
    </I18nProvider>,
  );
}

describe('example photo note', () => {
  it('names the coin in the photo above the attribution, in English', () => {
    renderPlate(makeCoin(SHARED));

    expect(screen.getByTestId('coin-detail-example-photo')).toHaveTextContent('Example photo: 1880-S Morgan Dollar');
    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Images: Brandon Grossardt, Public domain');
  });

  it('is translated to Spanish', () => {
    renderPlate(makeCoin(SHARED), 'es');

    expect(screen.getByTestId('coin-detail-example-photo')).toHaveTextContent('Foto de ejemplo: 1880-S Morgan Dollar');
  });

  it('is absent when the photo shows this coin, and for a photo with nothing recorded', () => {
    const { unmount } = renderPlate(makeCoin({ ...SHARED, year: 1880, mintMark: 'S' }));
    expect(screen.queryByTestId('coin-detail-example-photo')).not.toBeInTheDocument();
    unmount();

    renderPlate(makeCoin({ ...SHARED, obverseImageYear: null, obverseImageMintMark: null }));
    expect(screen.queryByTestId('coin-detail-example-photo')).not.toBeInTheDocument();
  });

  it('is absent when the coin has no photo', () => {
    renderPlate(makeCoin());
    expect(screen.queryByTestId('coin-detail-example-photo')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-no-photo')).toBeInTheDocument();
  });

  it('follows the side in front when the coin is swapped', async () => {
    const user = userEvent.setup();
    renderPlate(makeCoin({ ...SHARED, year: 1880, mintMark: 'S', reverseImageYear: 1881, reverseImageMintMark: 'O' }));
    expect(screen.queryByTestId('coin-detail-example-photo')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show reverse' }));

    expect(screen.getByTestId('coin-detail-example-photo')).toHaveTextContent('Example photo: 1881-O Morgan Dollar');
  });

  it('is repeated in the lightbox for the side on view', async () => {
    const user = userEvent.setup();
    renderPlate(makeCoin(SHARED));

    await user.click(screen.getByTestId('coin-detail-magnifier'));

    expect(screen.getByTestId('coin-lightbox-example-photo')).toHaveTextContent('Example photo: 1880-S Morgan Dollar');
  });
});
