/**
 * Tests for: WaitingMarks, also on /offline
 * Contract source: runs/run_20261226_165951/plan.md § Interface Contract → Component: WaitingMarks, Pages, Copy
 * Covers criteria: #25, #33 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { OfflineView } from '@/components/pwa/offline-view';
import { WaitingMarks } from '@/components/pwa/waiting-marks';
import { setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { confirmMarks, markOwned, releaseMark, undoMark } from '@/lib/pending-owned';

vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  readShellPaths: vi.fn(() => Promise.resolve([])),
}));

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
});

afterEach(() => {
  cleanup();
});

describe('WaitingMarks', () => {
  it('renders nothing at zero', () => {
    const { container } = render(<WaitingMarks />);

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps an empty place at zero when asked to', () => {
    const { container } = render(<WaitingMarks reserve />);

    expect(container).not.toBeEmptyDOMElement();
    expect(container).toHaveTextContent('');
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
  });

  it('counts held and released marks, updates without a reload and ignores sent ones', () => {
    render(<WaitingMarks />);

    act(() => {
      markOwned('user-1', 'a', 'A');
    });
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');
    expect(screen.getByTestId('waiting-marks')).toHaveClass('print:hidden');
    expect(screen.getByTestId('waiting-marks')).not.toHaveAttribute('aria-live');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => {
      markOwned('user-1', 'b', 'B');
      releaseMark('user-1', 'b');
      markOwned('user-1', 'c', 'C');
    });
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('3 coins waiting to be saved');

    act(() => {
      confirmMarks('user-1', ['b'], Date.now());
      undoMark('user-1', 'c');
    });
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');

    act(() => undoMark('user-1', 'a'));
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
  });

  it('does not count another account’s marks', () => {
    localStorage.setItem(
      'ccc-pending-owned:user-2:a',
      JSON.stringify({ v: 1, coinId: 'a', label: 'a', markedAt: 1, heldBy: null, sentAt: null }),
    );

    const { container } = render(<WaitingMarks />);

    expect(container).toBeEmptyDOMElement();
  });

  it('speaks Spanish', () => {
    markOwned('user-1', 'a', 'A');
    render(
      <I18nProvider initialLocale="es">
        <WaitingMarks />
      </I18nProvider>,
    );
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 moneda pendiente de guardar');

    act(() => {
      markOwned('user-1', 'b', 'B');
    });
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('2 monedas pendientes de guardar');
  });
});

describe('/offline', () => {
  it('shows the line while marks wait', async () => {
    markOwned('user-1', 'a', 'A');
    markOwned('user-1', 'b', 'B');

    render(<OfflineView />);
    await act(async () => {});

    expect(screen.getByTestId('offline-page')).toContainElement(screen.getByTestId('waiting-marks'));
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('2 coins waiting to be saved');
  });

  it('shows no line without marks', async () => {
    render(<OfflineView />);
    await act(async () => {});

    expect(screen.getByTestId('offline-list-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
  });
});
