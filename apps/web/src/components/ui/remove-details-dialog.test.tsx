/**
 * Tests for: RemoveDetailsDialog
 * Contract source: plan.md § Interface Contract → Component: RemoveDetailsDialog
 * Covers criteria: #15 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RemoveDetailsDialog, type RemoveDetailsRequest } from '@/components/ui/remove-details-dialog';

function setup(request: RemoveDetailsRequest | null) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<RemoveDetailsDialog request={request} onConfirm={onConfirm} onCancel={onCancel} />);
  return { onConfirm, onCancel };
}

describe('RemoveDetailsDialog', () => {
  it('renders nothing when the request is null', () => {
    setup(null);
    expect(screen.queryByTestId('remove-details')).not.toBeInTheDocument();
  });

  it('asks about one coin, naming it, and says its details are deleted too', () => {
    setup({ kind: 'one', title: 'Lincoln Wheat Cent 1909' });

    const panel = screen.getByTestId('remove-details-panel');
    expect(panel).toHaveAttribute('data-variant', 'danger');
    expect(panel).toHaveTextContent('Remove Lincoln Wheat Cent 1909?');
    expect(panel).toHaveTextContent('The copies, price and note you saved for this coin are deleted too.');
    expect(screen.getByTestId('remove-details-confirm')).toHaveTextContent('Remove');
  });

  it('names a different coin when given a different title', () => {
    setup({ kind: 'one', title: 'Morgan Dollar' });
    expect(screen.getByTestId('remove-details-panel')).toHaveTextContent('Remove Morgan Dollar?');
  });

  it('asks about several coins with both counts', () => {
    setup({ kind: 'many', coins: 5, withDetails: 2 });

    const panel = screen.getByTestId('remove-details-panel');
    expect(panel).toHaveTextContent('Mark 5 coins as missing?');
    expect(panel).toHaveTextContent('Coins with saved copies, a price or a note: 2. Those details are deleted too.');
    expect(screen.getByTestId('remove-details-confirm')).toHaveTextContent('Mark missing');
  });

  it('uses the singular title for one coin', () => {
    setup({ kind: 'many', coins: 1, withDetails: 1 });
    expect(screen.getByTestId('remove-details-panel')).toHaveTextContent('Mark 1 coin as missing?');
    expect(screen.getByTestId('remove-details-panel')).not.toHaveTextContent('Mark 1 coins');
  });

  it('shows no amounts or notes', () => {
    setup({ kind: 'many', coins: 3, withDetails: 3 });
    expect(screen.getByTestId('remove-details-panel').textContent).not.toMatch(/[$€£]/);
  });

  it('calls onConfirm on confirm and onCancel on cancel, scrim and Escape', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = setup({ kind: 'one', title: 'X' });

    await user.click(screen.getByTestId('remove-details-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('remove-details-cancel'));
    await user.click(screen.getByTestId('remove-details-overlay'));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(3);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the cancel button (manageFocus)', () => {
    setup({ kind: 'one', title: 'X' });
    expect(screen.getByTestId('remove-details-cancel')).toHaveFocus();
  });
});
