/**
 * Tests for: ConfirmDialog (default + danger variant)
 * Contract source: runs/run_20261011_095624/plan.md § Interface Contract → Component: ConfirmDialog
 *                   runs/run_20261206_215505/plan.md § Interface Contract → Class contracts asserted by modified tests
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Component: ConfirmDialog, Sheet
 * Covers criteria: #12 (from prd.md); #4, #7 (from run_20261206_215505's prd.md); #11, #15 (from run_20261212_220243's prd.md)
 *
 * run_20261206_215505: the danger confirm test expects bg-danger-strong and text-on-danger (was
 * "danger token and white text"); a block is added for the scrim overlay and the raised panel.
 * run_20261212_220243: a block for the opt-in `manageFocus` prop (focus the cancel button on open, keep Tab inside,
 * return focus on close). Every other test is unchanged.
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

function renderDialog(overrides: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const utils = render(
    <ConfirmDialog
      open
      title="Delete this set?"
      description="This action cannot be undone."
      confirmLabel="Delete set"
      cancelLabel="Cancel"
      onConfirm={onConfirm}
      onCancel={onCancel}
      testIdPrefix="confirm-dialog"
      {...overrides}
    />,
  );
  return { ...utils, onConfirm, onCancel };
}

describe('ConfirmDialog', () => {
  it('renders nothing when closed', () => {
    renderDialog({ open: false });
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });

  it('renders the title and description when open', () => {
    renderDialog();
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    expect(screen.getByText('Delete this set?')).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument();
  });

  it('calls onConfirm when the confirm button is clicked', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog();

    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel when the cancel button is clicked', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog();

    await user.click(screen.getByTestId('confirm-dialog-cancel'));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('calls onCancel when the overlay is clicked', async () => {
    const user = userEvent.setup();
    const { onCancel } = renderDialog();

    await user.click(screen.getByTestId('confirm-dialog-overlay'));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when Escape is pressed', async () => {
    const user = userEvent.setup();
    const { onCancel } = renderDialog();

    await user.keyboard('{Escape}');

    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmDialog: variants', () => {
  it('defaults to the default variant and keeps its look', () => {
    renderDialog();
    const panel = screen.getByTestId('confirm-dialog-panel');
    expect(panel).toHaveAttribute('data-variant', 'default');
    expect(panel).toHaveAttribute('role', 'alertdialog');
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(panel).toHaveAttribute('aria-label', 'Delete this set?');
    expect(screen.getByTestId('confirm-dialog-confirm').className).not.toContain('bg-danger');
    // default description stays a paragraph
    expect(screen.getByText('This action cannot be undone.').tagName).toBe('P');
  });

  it('marks an explicit default variant the same way', () => {
    renderDialog({ variant: 'default' });
    expect(screen.getByTestId('confirm-dialog-panel')).toHaveAttribute('data-variant', 'default');
  });

  it('danger variant marks the panel and keeps the alertdialog semantics', () => {
    renderDialog({ variant: 'danger' });
    const panel = screen.getByTestId('confirm-dialog-panel');
    expect(panel).toHaveAttribute('data-variant', 'danger');
    expect(panel).toHaveAttribute('role', 'alertdialog');
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(panel).toHaveAttribute('aria-label', 'Delete this set?');
  });

  it('danger variant styles the confirm button with danger-strong and on-danger text, not white', () => {
    renderDialog({ variant: 'danger' });
    const confirm = screen.getByTestId('confirm-dialog-confirm');
    expect(confirm).toHaveClass('bg-danger-strong', 'text-on-danger');
    expect(confirm).not.toHaveClass('text-white');
    expect(screen.getByTestId('confirm-dialog-cancel').className).not.toContain('bg-danger');
  });

  it('danger variant does not render the description inside a paragraph, so block content is valid', () => {
    renderDialog({
      variant: 'danger',
      description: (
        <>
          <span>Body copy.</span>
          <p>Reassurance note.</p>
        </>
      ),
    });
    expect(screen.getByText('Body copy.').closest('p')).toBeNull();
    expect(screen.getByText('Reassurance note.')).toBeInTheDocument();
  });

  it('danger variant uses the same test ids and callbacks', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog({ variant: 'danger', testIdPrefix: 'set-editor-delete-confirm' });

    expect(screen.getByTestId('set-editor-delete-confirm')).toBeInTheDocument();
    expect(screen.getByTestId('set-editor-delete-confirm-overlay')).toBeInTheDocument();

    await user.click(screen.getByTestId('set-editor-delete-confirm-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('set-editor-delete-confirm-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId('set-editor-delete-confirm-overlay'));
    expect(onCancel).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(3);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('danger variant still renders nothing when closed', () => {
    renderDialog({ variant: 'danger', open: false });
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
  });
});

describe('ConfirmDialog: theme tokens (run_20261206_215505, criteria 4 and 7)', () => {
  it.each(['default', 'danger'] as const)('%s variant: the overlay is a scrim, not a hard-coded black', (variant) => {
    renderDialog({ variant });

    const overlay = screen.getByTestId('confirm-dialog-overlay');
    expect(overlay).toHaveClass('bg-scrim');
    expect(overlay).not.toHaveClass('bg-black/40');
  });

  it('danger variant: the panel is a raised surface, not a hard-coded white', () => {
    renderDialog({ variant: 'danger' });

    const panel = screen.getByTestId('confirm-dialog-panel');
    expect(panel).toHaveClass('bg-raised');
    expect(panel).not.toHaveClass('bg-white');
  });

  it('danger variant: the cancel button uses the card surface, not a hard-coded white', () => {
    renderDialog({ variant: 'danger' });

    const cancel = screen.getByTestId('confirm-dialog-cancel');
    expect(cancel).not.toHaveClass('bg-white');
    expect(cancel.className).toContain('bg-card');
  });

  it('default variant: the confirm button uses danger tokens for its border and text, not red-600', () => {
    renderDialog({ variant: 'default' });

    const confirm = screen.getByTestId('confirm-dialog-confirm');
    expect(confirm).toHaveClass('border-danger', 'text-danger');
    expect(confirm).not.toHaveClass('border-red-600');
    expect(confirm).not.toHaveClass('text-red-600');
  });
});

describe('ConfirmDialog: manageFocus (run_20261212_220243, criteria 11 and 15)', () => {
  it('does not move focus by default (existing callers are unchanged)', () => {
    renderDialog();
    expect(screen.getByTestId('confirm-dialog-cancel')).not.toHaveFocus();
  });

  it('focuses the cancel button on open', () => {
    renderDialog({ manageFocus: true });
    expect(screen.getByTestId('confirm-dialog-cancel')).toHaveFocus();
  });

  it('keeps Tab inside the dialog: from the last button it wraps to the first, and Shift+Tab goes back', async () => {
    const user = userEvent.setup();
    renderDialog({ manageFocus: true });
    const cancel = screen.getByTestId('confirm-dialog-cancel');
    const confirm = screen.getByTestId('confirm-dialog-confirm');

    expect(cancel).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });

  it('does not let Tab reach an element outside the dialog', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <>
        <button type="button" data-testid="outside">
          outside
        </button>
        <ConfirmDialog
          open
          title="T"
          description="D"
          confirmLabel="Yes"
          cancelLabel="No"
          onConfirm={vi.fn()}
          onCancel={onCancel}
          testIdPrefix="confirm-dialog"
          manageFocus
        />
      </>,
    );

    for (let i = 0; i < 5; i += 1) {
      await user.tab();
      expect(screen.getByTestId('outside')).not.toHaveFocus();
    }
  });

  it('returns focus to the element that had it before opening, when it is still in the document', () => {
    function Harness({ open }: { open: boolean }) {
      return (
        <>
          <button type="button" data-testid="opener">
            open
          </button>
          <ConfirmDialog
            open={open}
            title="T"
            description="D"
            confirmLabel="Yes"
            cancelLabel="No"
            onConfirm={vi.fn()}
            onCancel={vi.fn()}
            testIdPrefix="confirm-dialog"
            manageFocus
          />
        </>
      );
    }
    const { rerender } = render(<Harness open={false} />);
    screen.getByTestId('opener').focus();
    expect(screen.getByTestId('opener')).toHaveFocus();

    rerender(<Harness open />);
    expect(screen.getByTestId('confirm-dialog-cancel')).toHaveFocus();

    rerender(<Harness open={false} />);
    expect(screen.getByTestId('opener')).toHaveFocus();
  });

  it('does not throw when the element that had focus was removed while open', () => {
    function Harness({ open, showOpener }: { open: boolean; showOpener: boolean }) {
      return (
        <>
          {showOpener && (
            <button type="button" data-testid="opener">
              open
            </button>
          )}
          <ConfirmDialog
            open={open}
            title="T"
            description="D"
            confirmLabel="Yes"
            cancelLabel="No"
            onConfirm={vi.fn()}
            onCancel={vi.fn()}
            testIdPrefix="confirm-dialog"
            manageFocus
          />
        </>
      );
    }
    const { rerender } = render(<Harness open={false} showOpener />);
    screen.getByTestId('opener').focus();
    rerender(<Harness open showOpener />);
    rerender(<Harness open showOpener={false} />);

    expect(() => rerender(<Harness open={false} showOpener={false} />)).not.toThrow();
    expect(screen.queryByTestId('opener')).not.toBeInTheDocument();
  });
});
