/**
 * Tests for: YourReportsCard and ReportStatusPill
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: coin page and § Interface Contract →
 *                  Component: YourReportsCard, Component: ReportStatusPill
 * Covers criteria: #15, #20 (from prd.md), R17, R18, R19 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * `now` is passed in so the 30-day window is deterministic. Replies are plain text: line breaks are kept by a
 * `whitespace-pre-line` class and long words wrap with `overflow-wrap: anywhere`; markup in a reply is never parsed.
 */

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { MyDataReport } from '@coin-collector/shared';
import { ReportStatusPill } from '@/components/reports/report-status-pill';
import { YourReportsCard } from '@/components/reports/your-reports-card';
import { I18nProvider } from '@/lib/i18n/i18n-context';

const NOW = new Date('2026-12-15T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

function report(overrides: Partial<MyDataReport> = {}): MyDataReport {
  return {
    id: 'r1',
    coinId: 'coin-1',
    coin: { id: 'coin-1', country: 'USA', denomination: '1 Cent', year: 1943, mintMark: 'D', variety: '', name: 'Lincoln' },
    category: 'mintage',
    suggestedValue: null,
    shownValue: null,
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    ...overrides,
  };
}

describe('ReportStatusPill', () => {
  it.each([
    ['open', 'Open'],
    ['fixed', 'Fixed'],
    ['wont_fix', "Won't fix"],
    ['duplicate', 'Duplicate'],
  ] as const)('shows %s as "%s" and carries the status', (status, text) => {
    render(<ReportStatusPill status={status} />);

    const pill = screen.getByTestId('report-status-pill');
    expect(pill).toHaveTextContent(text);
    expect(pill).toHaveAttribute('data-status', status);
  });

  it('is translated', () => {
    render(
      <I18nProvider initialLocale="es">
        <ReportStatusPill status="fixed" />
      </I18nProvider>,
    );

    expect(screen.getByTestId('report-status-pill')).toHaveTextContent('Corregido');
  });
});

describe('YourReportsCard', () => {
  it('renders nothing when there are no reports', () => {
    const { container } = render(<YourReportsCard reports={[]} now={NOW} />);

    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when no report qualifies (resolved more than 30 days ago)', () => {
    const { container } = render(
      <YourReportsCard reports={[report({ status: 'fixed', resolvedAt: daysAgo(31) })]} now={NOW} />,
    );

    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('is a labelled section with one item per qualifying report', () => {
    render(
      <YourReportsCard
        reports={[
          report({ id: 'a' }),
          report({ id: 'b', category: 'year', status: 'fixed', resolvedAt: daysAgo(3) }),
          report({ id: 'c', category: 'photo', status: 'duplicate', resolvedAt: daysAgo(60) }),
        ]}
        now={NOW}
      />,
    );

    const card = screen.getByTestId('coin-detail-reports-card');
    expect(card.tagName).toBe('SECTION');
    expect(card).toHaveAttribute('aria-label', 'Your reports on this coin');
    expect(within(card).getAllByTestId('coin-detail-reports-item')).toHaveLength(2);
  });

  it('labels each item with the long category name and a status pill', () => {
    render(
      <YourReportsCard
        reports={[
          report({ id: 'a', category: 'specs', createdAt: new Date('2026-12-02T00:00:00Z') }),
          report({ id: 'b', category: 'mintage', status: 'wont_fix', resolvedAt: daysAgo(1) }),
        ]}
        now={NOW}
      />,
    );

    const items = screen.getAllByTestId('coin-detail-reports-item');
    expect(within(items[0]).getByTestId('coin-detail-reports-item-label')).toHaveTextContent(
      'Your report: Specs (diameter, weight, thickness, material)',
    );
    expect(within(items[0]).getByTestId('report-status-pill')).toHaveAttribute('data-status', 'open');
    expect(within(items[1]).getByTestId('coin-detail-reports-item-label')).toHaveTextContent('Your report: Mintage');
    expect(within(items[1]).getByTestId('report-status-pill')).toHaveAttribute('data-status', 'wont_fix');
  });

  it('lists the newest report first', () => {
    render(
      <YourReportsCard
        reports={[
          report({ id: 'old', category: 'year', createdAt: new Date('2026-11-01T00:00:00Z') }),
          report({ id: 'new', category: 'mintage', createdAt: new Date('2026-12-10T00:00:00Z') }),
        ]}
        now={NOW}
      />,
    );

    const labels = screen.getAllByTestId('coin-detail-reports-item-label').map((el) => el.textContent);
    expect(labels).toEqual(['Your report: Mintage', 'Your report: Year']);
  });

  it('shows the reply in quotes when there is one, and no reply element otherwise', () => {
    render(
      <YourReportsCard
        reports={[
          report({ id: 'a', status: 'fixed', resolvedAt: daysAgo(1), reply: 'Fixed in fixtures', createdAt: new Date('2026-12-02T00:00:00Z') }),
          report({ id: 'b', category: 'year' }),
        ]}
        now={NOW}
      />,
    );

    const [withReply, withoutReply] = screen.getAllByTestId('coin-detail-reports-item');
    expect(within(withReply).getByTestId('coin-detail-reports-reply')).toHaveTextContent('“Fixed in fixtures”');
    expect(within(withoutReply).queryByTestId('coin-detail-reports-reply')).not.toBeInTheDocument();
  });

  it('keeps a reply as plain text: line breaks kept, long words wrapped, markup never parsed', () => {
    render(
      <YourReportsCard
        reports={[
          report({ status: 'fixed', resolvedAt: daysAgo(1), reply: 'Line one\n<b>bold</b> https://example.com/' + 'x'.repeat(200) }),
        ]}
        now={NOW}
      />,
    );

    const reply = screen.getByTestId('coin-detail-reports-reply');
    expect(reply.className).toContain('whitespace-pre-line');
    expect(reply.className).toContain('[overflow-wrap:anywhere]');
    expect(reply.textContent).toContain('<b>bold</b>');
    expect(reply.querySelector('b')).toBeNull();
    expect(reply.querySelector('a')).toBeNull();
  });

  it('shows the Fixed hint under a fixed report only', () => {
    render(
      <YourReportsCard
        reports={[
          report({ id: 'a', status: 'fixed', resolvedAt: daysAgo(1), createdAt: new Date('2026-12-03T00:00:00Z') }),
          report({ id: 'b', category: 'year', status: 'wont_fix', resolvedAt: daysAgo(1), createdAt: new Date('2026-12-02T00:00:00Z') }),
          report({ id: 'c', category: 'photo', createdAt: new Date('2026-12-01T00:00:00Z') }),
        ]}
        now={NOW}
      />,
    );

    const items = screen.getAllByTestId('coin-detail-reports-item');
    expect(within(items[0]).getByTestId('coin-detail-reports-fixed-hint')).toHaveTextContent(
      'The page shows the new value once the catalog is updated.',
    );
    expect(within(items[1]).queryByTestId('coin-detail-reports-fixed-hint')).not.toBeInTheDocument();
    expect(within(items[2]).queryByTestId('coin-detail-reports-fixed-hint')).not.toBeInTheDocument();
  });

  it('has one See all link to /catalog/mine/reports, however many reports there are', () => {
    render(
      <YourReportsCard
        reports={[report({ id: 'a' }), report({ id: 'b', category: 'year' }), report({ id: 'c', category: 'photo' })]}
        now={NOW}
      />,
    );

    const links = screen.getAllByTestId('coin-detail-reports-see-all');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/catalog/mine/reports');
    expect(links[0]).toHaveTextContent('See all your reports');
  });

  it('defaults `now` to the real clock', () => {
    render(
      <YourReportsCard
        reports={[report({ id: 'recent', status: 'fixed', resolvedAt: new Date(Date.now() - 86_400_000) })]}
      />,
    );

    expect(screen.getAllByTestId('coin-detail-reports-item')).toHaveLength(1);
  });

  it('speaks Spanish with the Spanish dictionary', () => {
    render(
      <I18nProvider initialLocale="es">
        <YourReportsCard reports={[report({ status: 'fixed', resolvedAt: daysAgo(1) })]} now={NOW} />
      </I18nProvider>,
    );

    expect(screen.getByTestId('coin-detail-reports-card')).toHaveAttribute('aria-label', 'Tus informes sobre esta moneda');
    expect(screen.getByTestId('coin-detail-reports-item-label')).toHaveTextContent('Tu informe: Tirada');
    expect(screen.getByTestId('coin-detail-reports-see-all')).toHaveTextContent('Ver todos tus informes');
    expect(screen.getByTestId('coin-detail-reports-fixed-hint')).toHaveTextContent(
      'La página muestra el valor nuevo cuando se actualiza el catálogo.',
    );
  });
});
