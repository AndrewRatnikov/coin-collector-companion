/**
 * Tests for: QuickAddEntry offline state
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → QuickAddEntry, Approach 8
 * Covers criteria: #33, #34 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QuickAddEntry } from '@/components/quick-add/quick-add-entry';
import { I18nProvider } from '@/lib/i18n/i18n-context';

const VARIANTS = [
  ['fab', 'quick-add-fab'],
  ['button', 'quick-add-button'],
] as const;

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.each(VARIANTS)('QuickAddEntry variant %s', (variant, testId) => {
  it('opens the sheet when online, with no note', () => {
    const onOpen = vi.fn();
    render(<QuickAddEntry variant={variant} onOpen={onOpen} />);

    fireEvent.click(screen.getByTestId(testId));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(testId)).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByTestId('quick-add-offline-note')).not.toBeInTheDocument();
  });

  it('looks disabled offline and explains instead of opening', () => {
    const onOpen = vi.fn();
    render(<QuickAddEntry variant={variant} onOpen={onOpen} />);
    setOnline(false);
    const trigger = screen.getByTestId(testId);
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    expect(trigger).not.toHaveAttribute('disabled');
    expect(screen.queryByTestId('quick-add-offline-note')).not.toBeInTheDocument();

    fireEvent.click(trigger);

    expect(onOpen).not.toHaveBeenCalled();
    const note = screen.getByTestId('quick-add-offline-note');
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveTextContent('Quick add needs a connection.');

    act(() => {
      vi.advanceTimersByTime(3900);
    });
    expect(screen.getByTestId('quick-add-offline-note')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByTestId('quick-add-offline-note')).not.toBeInTheDocument();
  });

  it('works again when the connection returns, without a reload', () => {
    const onOpen = vi.fn();
    render(<QuickAddEntry variant={variant} onOpen={onOpen} />);
    setOnline(false);
    fireEvent.click(screen.getByTestId(testId));

    setOnline(true);

    expect(screen.queryByTestId('quick-add-offline-note')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId(testId));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe('both entry points', () => {
  it('shows one note, for the clicked one', () => {
    render(
      <>
        <QuickAddEntry variant="fab" onOpen={vi.fn()} />
        <QuickAddEntry variant="button" onOpen={vi.fn()} />
      </>,
    );
    setOnline(false);

    fireEvent.click(screen.getByTestId('quick-add-fab'));

    expect(screen.getAllByTestId('quick-add-offline-note')).toHaveLength(1);
  });

  it('explains in Spanish', () => {
    render(
      <I18nProvider initialLocale="es">
        <QuickAddEntry variant="fab" onOpen={vi.fn()} />
      </I18nProvider>,
    );
    setOnline(false);

    fireEvent.click(screen.getByTestId('quick-add-fab'));

    expect(screen.getByTestId('quick-add-offline-note')).toHaveTextContent('Para añadir monedas necesitas conexión.');
  });
});
