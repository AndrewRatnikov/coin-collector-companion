/**
 * Tests for: Coverage
 * Contract source: runs/run_20261117_063301/plan.md § Interface Contract → Component: Coverage
 *                  runs/run_20270101_144731/plan.md § Interface Contract → Component: Coverage (MODIFY)
 * Covers criteria: #17 (from run_20261117_063301's prd.md), #20 (from run_20270101_144731's prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { Coverage } from '@/components/landing/coverage';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import en from '@/lib/i18n/locales/en';
import { COVERAGE_FALLBACKS, type UsCoverageEntry } from '@/lib/landing/landing-data';

const US_LABELS = [
  'Lincoln cents',
  'Jefferson nickels',
  'Roosevelt dimes',
  'Washington and State quarters',
  'Morgan and Peace dollars',
  'Modern dollars',
];

const US_FALLBACK_COUNTS = [288, 194, 168, 246, 119, 227];

const GIVEN_US: UsCoverageEntry[] = [
  { id: 'lincoln', labelKey: 'landing.coverageUsLincoln', count: 301, href: '/sets/canonical/lc' },
  { id: 'jefferson', labelKey: 'landing.coverageUsJefferson', count: 302, href: '/sets/canonical/jn' },
  { id: 'roosevelt', labelKey: 'landing.coverageUsRoosevelt', count: 303, href: '/sets/canonical/rd' },
  { id: 'quarters', labelKey: 'landing.coverageUsQuarters', count: 304, href: '/sets/canonical' },
  { id: 'morganPeace', labelKey: 'landing.coverageUsMorganPeace', count: 305, href: '/sets/canonical' },
  { id: 'modernDollars', labelKey: 'landing.coverageUsModernDollars', count: 306, href: '/sets/canonical' },
];

describe('Coverage', () => {
  it('shows the fallback counts in the meta line and the United States rows', () => {
    render(<Coverage counts={COVERAGE_FALLBACKS} />);

    expect(screen.getByTestId('landing-coverage-ukraine-meta')).toHaveTextContent(
      '187 circulation · 31 commemoratives',
    );
    const entries = screen.getAllByTestId('landing-coverage-us-entry');
    expect(entries).toHaveLength(6);
    entries.forEach((entry, index) => {
      expect(entry).toHaveTextContent(US_LABELS[index] ?? '');
      expect(entry).toHaveTextContent(`${US_FALLBACK_COUNTS[index]} coins`);
      expect(entry).toHaveAttribute('href', '/sets/canonical');
    });
  });

  it('shows the counts it is given (not constants)', () => {
    render(<Coverage counts={{ coins: 150, keyDates: 9, circulation: 200, commemoratives: 40 }} us={GIVEN_US} />);

    expect(screen.getByTestId('landing-coverage-ukraine-meta')).toHaveTextContent(
      '200 circulation · 40 commemoratives',
    );
    const entries = screen.getAllByTestId('landing-coverage-us-entry');
    expect(entries.map((entry) => entry.getAttribute('href'))).toEqual(GIVEN_US.map((entry) => entry.href));
    entries.forEach((entry, index) => {
      expect(entry).toHaveTextContent(US_LABELS[index] ?? '');
      expect(entry).toHaveTextContent(`${301 + index} coins`);
    });
    expect(screen.getByTestId('landing-coverage-us')).not.toHaveTextContent('288');
  });

  it('has an h2, the intro, and a submit link to /catalog', () => {
    render(<Coverage counts={COVERAGE_FALLBACKS} />);

    const root = screen.getByTestId('landing-coverage');
    expect(within(root).getByRole('heading', { level: 2, name: en['landing.coverageHeading'] })).toBeInTheDocument();
    expect(root).toHaveTextContent(en['landing.coverageIntro']);
    const submit = screen.getByTestId('landing-coverage-submit');
    expect(submit).toHaveAttribute('href', '/catalog');
    expect(submit).toHaveTextContent(en['landing.coverageSubmit']);
  });

  it('has a United States card with a title and no year span, and the Ukraine card as before', () => {
    render(<Coverage counts={COVERAGE_FALLBACKS} />);

    const root = screen.getByTestId('landing-coverage');
    const us = within(root).getByTestId('landing-coverage-us');
    expect(within(us).getByRole('heading', { level: 3 }).textContent).toBe('United States coins');
    expect(us).not.toHaveTextContent('1909');
    expect(us).not.toHaveTextContent(/key date/i);
    expect(within(us).getByTestId('placeholder-coin')).toBeInTheDocument();
    expect(within(us).getAllByRole('listitem')).toHaveLength(6);
    expect(root).toHaveTextContent(en['landing.coverageUkraineTitle']);
    expect(root).toHaveTextContent(en['landing.coverageUkraineBody']);
    expect(root).toHaveTextContent('1992–');
    expect(within(root).getAllByTestId('placeholder-coin')).toHaveLength(2);
  });

  it('has no skeleton and no server waking notice', () => {
    render(<Coverage counts={COVERAGE_FALLBACKS} />);

    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
  });

  it('makes no claim about thousands of coins', () => {
    render(<Coverage counts={COVERAGE_FALLBACKS} />);

    expect(screen.getByTestId('landing-coverage').textContent).not.toMatch(/thousands/i);
  });

  it('renders in Spanish under a Spanish provider', () => {
    render(
      <I18nProvider initialLocale="es">
        <Coverage counts={COVERAGE_FALLBACKS} />
      </I18nProvider>,
    );

    expect(screen.getByTestId('landing-coverage-submit')).not.toHaveTextContent(en['landing.coverageSubmit']);
    const us = screen.getByTestId('landing-coverage-us');
    expect(within(us).getByRole('heading', { level: 3 }).textContent).toBe('Monedas de Estados Unidos');
    const spanish = [
      'Centavos Lincoln',
      'Monedas de 5 centavos Jefferson',
      'Monedas de 10 centavos Roosevelt',
      'Cuartos de dólar Washington y de los estados',
      'Dólares Morgan y Peace',
      'Dólares modernos',
    ];
    screen.getAllByTestId('landing-coverage-us-entry').forEach((entry, index) => {
      expect(entry).toHaveTextContent(spanish[index] ?? '');
      expect(entry).toHaveTextContent(`${US_FALLBACK_COUNTS[index]} monedas`);
    });
  });
});
