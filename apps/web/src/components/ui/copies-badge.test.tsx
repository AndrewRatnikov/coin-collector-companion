/**
 * Tests for: CopiesBadge and NoteMark
 * Contract source: plan.md § Interface Contract → Component: CopiesBadge, NoteMark
 * Covers criteria: #17 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CopiesBadge } from '@/components/ui/copies-badge';
import { NoteMark } from '@/components/ui/note-mark';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';

beforeEach(() => {
  localStorage.clear();
});

describe('CopiesBadge', () => {
  it.each([0, 1, -3])('renders nothing for %s copies', (copies) => {
    const { container } = render(<CopiesBadge copies={copies} />);
    expect(screen.queryByTestId('copies-badge')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('shows ×N with an accessible name of "N copies"', () => {
    render(<CopiesBadge copies={2} />);
    const badge = screen.getByTestId('copies-badge');
    expect(badge).toHaveTextContent('×2');
    expect(badge).toHaveAttribute('role', 'img');
    expect(badge).toHaveAttribute('aria-label', '2 copies');
  });

  it('shows another number for another count', () => {
    render(<CopiesBadge copies={7} />);
    expect(screen.getByTestId('copies-badge')).toHaveTextContent('×7');
    expect(screen.getByTestId('copies-badge')).toHaveAttribute('aria-label', '7 copies');
  });

  it('shows the full number with a thousands separator', () => {
    render(<CopiesBadge copies={9999} />);
    expect(screen.getByTestId('copies-badge')).toHaveTextContent('×9,999');
  });

  it('uses the key-date badge colours', () => {
    render(<CopiesBadge copies={3} />);
    expect(screen.getByTestId('copies-badge')).toHaveClass('bg-accent-800', 'text-accent-100');
  });

  it('uses the given testId and className', () => {
    render(<CopiesBadge copies={3} testId="coin-card-copies" className="absolute" />);
    expect(screen.getByTestId('coin-card-copies')).toHaveClass('absolute');
    expect(screen.queryByTestId('copies-badge')).not.toBeInTheDocument();
  });

  it('reads in Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <CopiesBadge copies={4} />
      </I18nProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('copies-badge')).toHaveAttribute('aria-label', '4 ejemplares');
    });
  });
});

describe('NoteMark', () => {
  it('is an image named "Has a note"', () => {
    render(<NoteMark />);
    const mark = screen.getByTestId('note-mark');
    expect(mark).toHaveAttribute('role', 'img');
    expect(mark).toHaveAttribute('aria-label', 'Has a note');
  });

  it('uses the given testId and className', () => {
    render(<NoteMark testId="coin-card-note" className="absolute" />);
    expect(screen.getByTestId('coin-card-note')).toHaveClass('absolute');
    expect(screen.queryByTestId('note-mark')).not.toBeInTheDocument();
  });

  it('reads in Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <NoteMark />
      </I18nProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('note-mark')).toHaveAttribute('aria-label', 'Tiene una nota');
    });
  });
});
