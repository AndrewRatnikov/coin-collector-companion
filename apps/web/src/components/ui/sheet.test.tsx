/**
 * Tests for: Sheet
 * Contract source: runs/run_20261212_092734/plan.md § Approach §1, § Interface Contract → Component: Sheet
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Component: ConfirmDialog, Sheet
 * Covers criteria: #10 (focus and dialog behaviour of the bottom sheet), #22 (the right side is unchanged)
 *                  (from runs/run_20261212_092734/prd.md); #11, #15 (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * `side` defaults to 'right': the DOM, classes and behaviour stay as they were, with no focus handling (the
 * catalog's two sheets never pass it). `side="bottom"` adds a bottom-anchored dialog with no visible title
 * row, a close button first in DOM order, a pinned `footer`, and focus handling: focus moves to the close
 * button on open, Tab wraps inside the panel, and focus returns to the element that had it when the sheet closes.
 * Fixtures use roles and text only, because the contract lists no test ids for sheet content.
 *
 * run_20261212_220243: new props `suspended` (Escape and the Tab trap do nothing while a dialog is open on top) and
 * `closeDisabled` (× is disabled, scrim and Escape do nothing); both default false. `trapTab` is exported.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sheet, trapTab } from '@/components/ui/sheet';

interface HarnessProps {
  open: boolean;
  side?: 'right' | 'bottom';
  onClose?: () => void;
  withTrigger?: boolean;
  withFooter?: boolean;
  suspended?: boolean;
  closeDisabled?: boolean;
}

function Harness({
  open,
  side,
  onClose = () => {},
  withTrigger = true,
  withFooter = false,
  suspended,
  closeDisabled,
}: HarnessProps) {
  return (
    <>
      {withTrigger && <button type="button">Trigger</button>}
      <Sheet
        open={open}
        onClose={onClose}
        title="Morgan Dollars"
        side={side}
        suspended={suspended}
        closeDisabled={closeDisabled}
        footer={withFooter ? <button type="button">Use this checklist</button> : undefined}
      >
        <button type="button">Inside one</button>
        <p>Body text</p>
      </Sheet>
    </>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Trigger' });

afterEach(() => {
  document.body.style.overflow = '';
  vi.restoreAllMocks();
});

describe('Sheet: right side (the default)', () => {
  it('renders nothing while closed', () => {
    render(<Harness open={false} />);

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sheet-panel')).not.toBeInTheDocument();
  });

  it('renders an overlay and a modal dialog named by the title when open', () => {
    render(<Harness open />);

    expect(screen.getByTestId('sheet')).toBeInTheDocument();
    expect(screen.getByTestId('sheet-overlay')).toBeInTheDocument();
    const panel = screen.getByTestId('sheet-panel');
    expect(panel).toHaveAttribute('role', 'dialog');
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(panel).toHaveAttribute('aria-label', 'Morgan Dollars');
  });

  it('shows the title as a visible heading and a labelled close button', () => {
    render(<Harness open />);

    expect(screen.getByRole('heading', { name: 'Morgan Dollars' })).toBeInTheDocument();
    expect(screen.getByTestId('sheet-close')).toHaveAttribute('aria-label', 'Close');
    expect(within(screen.getByTestId('sheet-panel')).getByText('Body text')).toBeInTheDocument();
  });

  it('is anchored to the right and slides in from the right', async () => {
    render(<Harness open />);

    expect(screen.getByTestId('sheet').className).toContain('justify-end');
    expect(screen.getByTestId('sheet').className).not.toContain('items-end');
    const panel = screen.getByTestId('sheet-panel');
    expect(panel.className).toContain('max-w-md');
    expect(panel.className).not.toContain('max-h-[90dvh]');
    await waitFor(() => expect(panel.className).toContain('translate-x-0'));
    expect(panel.className).not.toContain('translate-y');
  });

  it('closes with Escape, the overlay and the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness open onClose={onClose} />);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('sheet-overlay'));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not call onClose for other keys', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness open onClose={onClose} />);

    await user.keyboard('a');

    expect(onClose).not.toHaveBeenCalled();
  });

  it('locks the body scroll while open and restores it on close', () => {
    document.body.style.overflow = 'auto';
    const view = render(<Harness open />);
    expect(document.body.style.overflow).toBe('hidden');

    view.rerender(<Harness open={false} />);

    expect(document.body.style.overflow).toBe('auto');
  });

  it('has no focus handling: focus stays where it was and does not move to the close button', () => {
    const view = render(<Harness open={false} />);
    trigger().focus();

    view.rerender(<Harness open />);

    expect(trigger()).toHaveFocus();
    expect(screen.getByTestId('sheet-close')).not.toHaveFocus();
  });
});

describe('Sheet: bottom side', () => {
  it('is anchored to the bottom as a modal dialog named by the title', () => {
    render(<Harness open side="bottom" />);

    expect(screen.getByTestId('sheet').className).toContain('items-end');
    const panel = screen.getByTestId('sheet-panel');
    expect(panel).toHaveAttribute('role', 'dialog');
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('dialog', { name: 'Morgan Dollars' })).toBe(panel);
    expect(panel.className).toContain('max-h-[90dvh]');
    expect(panel.className).toContain('rounded-t-[14px]');
    expect(panel.className).toContain('motion-reduce:transition-none');
    expect(panel.className).not.toContain('max-w-md');
  });

  it('slides up from the bottom instead of in from the right', async () => {
    render(<Harness open side="bottom" />);
    const panel = screen.getByTestId('sheet-panel');

    await waitFor(() => expect(panel.className).toContain('translate-y-0'));
    expect(panel.className).not.toContain('translate-y-full');
    expect(panel.className).not.toContain('translate-x');
  });

  it('shows no visible title row: the content shows the name', () => {
    render(<Harness open side="bottom" />);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('sheet-panel')).queryByText('Morgan Dollars')).not.toBeInTheDocument();
  });

  it('puts the close button first in DOM order, with the same test id and label', () => {
    render(<Harness open side="bottom" withFooter />);

    const buttons = within(screen.getByTestId('sheet-panel')).getAllByRole('button');
    expect(buttons[0]).toBe(screen.getByTestId('sheet-close'));
    expect(buttons[0]).toHaveAttribute('aria-label', 'Close');
    expect(buttons.slice(1).map((b) => b.textContent)).toEqual(['Inside one', 'Use this checklist']);
  });

  it('renders the children in a scrolling box and the footer pinned outside it', () => {
    render(<Harness open side="bottom" withFooter />);

    const panel = screen.getByTestId('sheet-panel');
    const body = screen.getByText('Body text');
    const footer = screen.getByRole('button', { name: 'Use this checklist' });
    const scroller = body.closest('[class*="overflow-y-auto"]');
    expect(scroller).not.toBeNull();
    expect(scroller?.contains(body)).toBe(true);
    expect(scroller?.contains(footer)).toBe(false);
    expect(panel.contains(footer)).toBe(true);
  });

  it('renders no footer box when none is given', () => {
    const without = render(<Harness open side="bottom" />);
    const childrenWithout = screen.getByTestId('sheet-panel').children.length;
    without.unmount();

    render(<Harness open side="bottom" withFooter />);
    const childrenWith = screen.getByTestId('sheet-panel').children.length;

    expect(childrenWith - childrenWithout).toBe(1);
  });

  it('closes with Escape, the overlay and the close button, and locks the body scroll while open', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    document.body.style.overflow = 'auto';
    const view = render(<Harness open side="bottom" onClose={onClose} />);
    expect(document.body.style.overflow).toBe('hidden');

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('sheet-overlay'));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(3);

    view.rerender(<Harness open={false} side="bottom" onClose={onClose} />);
    expect(document.body.style.overflow).toBe('auto');
  });

  describe('focus', () => {
    it('moves focus to the close button when it opens, without scrolling', () => {
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
      const view = render(<Harness open={false} side="bottom" />);
      trigger().focus();

      view.rerender(<Harness open side="bottom" />);

      expect(screen.getByTestId('sheet-close')).toHaveFocus();
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('returns focus to the element that had it when it closes', () => {
      const view = render(<Harness open={false} side="bottom" />);
      trigger().focus();
      view.rerender(<Harness open side="bottom" />);
      expect(trigger()).not.toHaveFocus();

      view.rerender(<Harness open={false} side="bottom" />);

      expect(trigger()).toHaveFocus();
    });

    it('returns focus to the remembered element, not to the first button on the page', () => {
      function Two({ open }: { open: boolean }) {
        return (
          <>
            <button type="button">First</button>
            <button type="button">Second</button>
            <Sheet open={open} onClose={() => {}} title="Morgan Dollars" side="bottom">
              <p>Body text</p>
            </Sheet>
          </>
        );
      }
      const view = render(<Two open={false} />);
      screen.getByRole('button', { name: 'Second' }).focus();
      view.rerender(<Two open />);

      view.rerender(<Two open={false} />);

      expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus();
      expect(screen.getByRole('button', { name: 'First' })).not.toHaveFocus();
    });

    it('does not throw and does not focus anything when the remembered element is gone', () => {
      const view = render(<Harness open={false} side="bottom" />);
      trigger().focus();
      view.rerender(<Harness open side="bottom" />);

      view.rerender(<Harness open side="bottom" withTrigger={false} />);
      expect(() => view.rerender(<Harness open={false} side="bottom" withTrigger={false} />)).not.toThrow();

      expect(screen.queryByRole('button', { name: 'Trigger' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
      expect(document.activeElement).toBe(document.body);
    });
  });

  describe('Tab trap', () => {
    it('wraps Tab from the last focusable (the footer) to the close button', async () => {
      const user = userEvent.setup();
      render(<Harness open side="bottom" withFooter />);
      screen.getByRole('button', { name: 'Use this checklist' }).focus();

      await user.tab();

      expect(screen.getByTestId('sheet-close')).toHaveFocus();
    });

    it('wraps Shift+Tab from the close button to the last focusable', async () => {
      const user = userEvent.setup();
      render(<Harness open side="bottom" withFooter />);
      screen.getByTestId('sheet-close').focus();

      await user.tab({ shift: true });

      expect(screen.getByRole('button', { name: 'Use this checklist' })).toHaveFocus();
    });

    it('lets Tab move normally between two buttons inside the panel', async () => {
      const user = userEvent.setup();
      render(<Harness open side="bottom" withFooter />);
      screen.getByRole('button', { name: 'Inside one' }).focus();

      await user.tab();

      expect(screen.getByRole('button', { name: 'Use this checklist' })).toHaveFocus();
    });

    it('brings focus back to the first focusable when it is outside the panel', async () => {
      const user = userEvent.setup();
      render(<Harness open side="bottom" withFooter />);
      trigger().focus();
      expect(trigger()).toHaveFocus();

      await user.tab();

      expect(screen.getByTestId('sheet-close')).toHaveFocus();
    });

    it('uses the last focusable of the children when there is no footer', async () => {
      const user = userEvent.setup();
      render(<Harness open side="bottom" />);
      screen.getByRole('button', { name: 'Inside one' }).focus();

      await user.tab();

      expect(screen.getByTestId('sheet-close')).toHaveFocus();
    });
  });
});

describe('Sheet: suspended (run_20261212_220243, a dialog is open on top)', () => {
  it('Escape does nothing while suspended, and works again afterwards', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const view = render(<Harness open side="bottom" onClose={onClose} suspended />);

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    view.rerender(<Harness open side="bottom" onClose={onClose} suspended={false} />);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the Tab trap does nothing while suspended: Tab from the last focusable does not wrap to the close button', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Harness open side="bottom" withFooter suspended />
        <button type="button" data-testid="on-top">
          dialog button
        </button>
      </>,
    );
    screen.getByRole('button', { name: 'Use this checklist' }).focus();

    await user.tab();

    expect(screen.getByTestId('sheet-close')).not.toHaveFocus();
  });

  it('defaults to not suspended', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness open side="bottom" onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not stop the focus return when the sheet finally closes', () => {
    const view = render(<Harness open={false} side="bottom" suspended />);
    trigger().focus();
    view.rerender(<Harness open side="bottom" suspended />);

    view.rerender(<Harness open={false} side="bottom" suspended />);

    expect(trigger()).toHaveFocus();
  });
});

describe('Sheet: closeDisabled (run_20261212_220243, a save is running)', () => {
  it('disables the close button', () => {
    render(<Harness open side="bottom" closeDisabled />);
    expect(screen.getByTestId('sheet-close')).toBeDisabled();
  });

  it('the close button is enabled by default', () => {
    render(<Harness open side="bottom" />);
    expect(screen.getByTestId('sheet-close')).toBeEnabled();
  });

  it('scrim, Escape and the close button do nothing', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness open side="bottom" onClose={onClose} closeDisabled />);

    await user.click(screen.getByTestId('sheet-overlay'));
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('sheet-close'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes again once enabled', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const view = render(<Harness open side="bottom" onClose={onClose} closeDisabled />);
    view.rerender(<Harness open side="bottom" onClose={onClose} closeDisabled={false} />);

    await user.click(screen.getByTestId('sheet-overlay'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('also holds on the right side', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness open onClose={onClose} closeDisabled />);

    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('sheet-overlay'));

    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('trapTab export', () => {
  it('is exported as a function', () => {
    expect(typeof trapTab).toBe('function');
  });
});
