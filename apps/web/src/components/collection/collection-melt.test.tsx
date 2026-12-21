/**
 * Tests for: CollectionMelt (silver and gold melt totals on the collection page)
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Component: CollectionMelt, Copy
 * Covers criteria: #12 (totals by metal), #14 (collection view shows the totals, metal value only, en and es)
 *                  (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * `useCollectionMelt` is mocked, so the component renders without a QueryClientProvider and no request is made.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CollectionMelt as CollectionMeltData, SpotPriceInfo } from '@coin-collector/shared';
import { CollectionMelt } from '@/components/collection/collection-melt';
import { useCollectionMelt } from '@/lib/hooks/use-collection-melt';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/hooks/use-collection-melt', () => ({
  useCollectionMelt: vi.fn(),
}));

const useCollectionMeltMock = vi.mocked(useCollectionMelt);

function spot(pricePerOztUsd: number, stale = false): SpotPriceInfo {
  return { pricePerOztUsd, fetchedAt: '2026-12-21T06:00:01.000Z', stale };
}

const BOTH: CollectionMeltData = {
  silver: { totalUsd: 69.61, spot: spot(30) },
  gold: { totalUsd: 967.6, spot: spot(4000, true) },
  totalUsd: 1037.21,
};

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as never;
}

function renderBlock(data: CollectionMeltData | undefined, locale: 'en' | 'es' = 'en') {
  useCollectionMeltMock.mockReturnValue(queryResult({ data }));
  return render(
    <I18nProvider initialLocale={locale}>
      <CollectionMelt />
    </I18nProvider>,
  );
}

beforeEach(() => {
  useCollectionMeltMock.mockReset();
});

describe('CollectionMelt with silver and gold', () => {
  it('shows the overall total, a row per metal with its amount, price and date, and the note', () => {
    renderBlock(BOTH);

    expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
    expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('Melt value: $1,037.21');
    expect(screen.getByTestId('collection-melt-silver')).toHaveTextContent('Silver');
    expect(screen.getByTestId('collection-melt-silver-amount')).toHaveTextContent('$69.61');
    expect(screen.getByTestId('collection-melt-silver-spot')).toHaveTextContent('at $30.00/oz on Dec 21, 2026');
    expect(screen.getByTestId('collection-melt-gold')).toHaveTextContent('Gold');
    expect(screen.getByTestId('collection-melt-gold-amount')).toHaveTextContent('$967.60');
    expect(screen.getByTestId('collection-melt-gold-spot')).toHaveTextContent('at $4,000.00/oz on Dec 21, 2026');
    expect(screen.getByTestId('collection-melt-note')).toHaveTextContent(
      'Metal value of every silver and gold coin you own, counting copies. Not the collector value.',
    );
  });

  it('marks only the stale metal, with text', () => {
    renderBlock(BOTH);

    expect(screen.getByTestId('collection-melt-gold-stale')).toHaveTextContent('Price is out of date');
    expect(screen.queryByTestId('collection-melt-silver-stale')).not.toBeInTheDocument();
  });

  it('marks silver instead when silver is the stale one', () => {
    renderBlock({
      ...BOTH,
      silver: { totalUsd: 69.61, spot: spot(30, true) },
      gold: { totalUsd: 967.6, spot: spot(4000) },
    });

    expect(screen.getByTestId('collection-melt-silver-stale')).toBeInTheDocument();
    expect(screen.queryByTestId('collection-melt-gold-stale')).not.toBeInTheDocument();
  });

  it('shows the amounts of other totals', () => {
    renderBlock({
      silver: { totalUsd: 23.2, spot: spot(30) },
      gold: { totalUsd: 1935.2, spot: spot(4000) },
      totalUsd: 1958.4,
    });

    expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('$1,958.40');
    expect(screen.getByTestId('collection-melt-silver-amount')).toHaveTextContent('$23.20');
    expect(screen.getByTestId('collection-melt-gold-amount')).toHaveTextContent('$1,935.20');
  });

  it('shows the Spanish copy', () => {
    renderBlock(BOTH, 'es');

    expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('Valor del metal:');
    expect(screen.getByTestId('collection-melt-silver')).toHaveTextContent('Plata');
    expect(screen.getByTestId('collection-melt-gold')).toHaveTextContent('Oro');
    expect(screen.getByTestId('collection-melt-gold-stale')).toHaveTextContent('Precio desactualizado');
    expect(screen.getByTestId('collection-melt-note')).toHaveTextContent(
      'Valor del metal de todas tus monedas de plata y oro, contando las copias. No es el valor de colección.',
    );
  });
});

describe('CollectionMelt with one metal', () => {
  it('shows the owned metal and its total when the other total is 0 with no price', () => {
    renderBlock({
      silver: { totalUsd: 69.61, spot: spot(30) },
      gold: { totalUsd: 0, spot: null },
      totalUsd: 69.61,
    });

    expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
    expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('$69.61');
    expect(screen.getByTestId('collection-melt-silver-amount')).toHaveTextContent('$69.61');
    expect(screen.queryByTestId('collection-melt-gold-spot')).not.toBeInTheDocument();
    expect(screen.queryByTestId('collection-melt-gold-stale')).not.toBeInTheDocument();
  });

  it('shows gold alone when silver is 0', () => {
    renderBlock({
      silver: { totalUsd: 0, spot: null },
      gold: { totalUsd: 967.6, spot: spot(4000) },
      totalUsd: 967.6,
    });

    expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
    expect(screen.getByTestId('collection-melt-gold-amount')).toHaveTextContent('$967.60');
    expect(screen.queryByTestId('collection-melt-silver-spot')).not.toBeInTheDocument();
  });
});

describe('CollectionMelt with a missing price', () => {
  it('drops the amount and says "No price yet" for a null total, and drops the overall total', () => {
    renderBlock({
      silver: { totalUsd: null, spot: null },
      gold: { totalUsd: 967.6, spot: spot(4000) },
      totalUsd: null,
    });

    expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
    expect(screen.queryByTestId('collection-melt-silver-amount')).not.toBeInTheDocument();
    expect(screen.queryByTestId('collection-melt-silver-spot')).not.toBeInTheDocument();
    expect(screen.getByTestId('collection-melt-silver')).toHaveTextContent('No price yet');
    expect(screen.queryByTestId('collection-melt-total')).not.toBeInTheDocument();
    expect(screen.getByTestId('collection-melt-gold-amount')).toHaveTextContent('$967.60');
    expect(screen.getByTestId('collection-melt-note')).toBeInTheDocument();
  });

  it('says it in Spanish', () => {
    renderBlock(
      {
        silver: { totalUsd: null, spot: null },
        gold: { totalUsd: 0, spot: null },
        totalUsd: null,
      },
      'es',
    );

    expect(screen.getByTestId('collection-melt-silver')).toHaveTextContent('Aún sin precio');
  });
});

describe('CollectionMelt renders nothing', () => {
  it('while loading', () => {
    useCollectionMeltMock.mockReturnValue(queryResult({ isLoading: true }));
    render(<CollectionMelt />);

    expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
  });

  it('on error', () => {
    useCollectionMeltMock.mockReturnValue(queryResult({ isError: true }));
    render(<CollectionMelt />);

    expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
  });

  it('when both metal totals are 0', () => {
    renderBlock({
      silver: { totalUsd: 0, spot: spot(30) },
      gold: { totalUsd: 0, spot: spot(4000) },
      totalUsd: 0,
    });

    expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
    expect(screen.queryByTestId('collection-melt-note')).not.toBeInTheDocument();
  });

  it('when both totals are 0 and there are no prices', () => {
    renderBlock({
      silver: { totalUsd: 0, spot: null },
      gold: { totalUsd: 0, spot: null },
      totalUsd: 0,
    });

    expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
  });
});
