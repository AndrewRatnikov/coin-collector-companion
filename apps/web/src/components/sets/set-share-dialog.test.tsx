/**
 * Tests for: SetShareDialog
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → Component: SetShareDialog
 * Covers criteria: #12, #13, #14, #15, #16
 *
 * CONTRACT_GAPs: none
 */

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SetShareDialog } from '@/components/sets/set-share-dialog';
import type { SetShareDialogProps } from '@/components/sets/set-share-dialog';
import { ApiError, apiFetch } from '@/lib/api-client';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
}));

const fetchMock = vi.mocked(apiFetch);

const ON_FAILED =
  'The change to “Show my progress” wasn’t saved. Anyone with the link can still see your progress.';
const OFF_FAILED = 'The change to “Show my progress” wasn’t saved. Your progress isn’t shared.';
const HINT =
  'Anyone with the link will see which coins in this set you have and which are missing. You can turn this off at any time.';

function renderDialog(props: Partial<SetShareDialogProps> = {}) {
  const handlers = {
    onClose: vi.fn<() => void>(),
    onSaving: vi.fn<() => void>(),
    onFailed: vi.fn<(value: boolean) => void>(),
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const user = userEvent.setup();
  const view = render(<SetShareDialog setId="set-1" shared={false} failed={false} {...handlers} {...props} />, {
    wrapper,
  });
  return { user, ...handlers, ...view };
}

/** Defined after userEvent.setup(), which installs its own clipboard stub. */
function clipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

const url = (id: string) => `${window.location.origin}/sets/public/${id}`;
const link = () => screen.getByTestId<HTMLInputElement>('set-share-link');
const selection = () => [link().selectionStart, link().selectionEnd];
const toggle = () => screen.getByTestId('set-share-progress-switch');

function stubViewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: desktop,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the dialog', () => {
  it.each([
    ['on desktop', true],
    ['on a phone', false],
  ])('is a named modal with one "Share this set" heading %s', (_label, desktop) => {
    stubViewport(desktop);
    renderDialog();

    const panel = screen.getByRole('dialog', { name: 'Share this set' });
    expect(panel).toHaveAttribute('aria-modal', 'true');
    expect(within(panel).getByTestId('set-share-dialog')).toBeInTheDocument();
    expect(within(panel).getAllByRole('heading', { level: 2, name: 'Share this set' })).toHaveLength(1);
  });

  it('takes focus, keeps Tab inside and closes on Escape', async () => {
    const { user, onClose } = renderDialog();
    const panel = screen.getByRole('dialog');

    expect(panel.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(panel.contains(document.activeElement)).toBe(true);
    }
    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the link', () => {
  it.each(['set-1', 'set-2'])('shows the absolute public URL of %s in a labelled read-only field', (setId) => {
    renderDialog({ setId });

    expect(screen.getByLabelText('Link to this set')).toBe(link());
    expect(link().tagName).toBe('INPUT');
    expect(link()).toHaveAttribute('type', 'text');
    expect(link()).toHaveAttribute('readonly');
    expect(link()).toHaveValue(url(setId));
  });

  it('selects its whole text on focus', () => {
    renderDialog();

    act(() => link().focus());

    expect(selection()).toEqual([0, url('set-1').length]);
  });

  it.each([false, true])('is copied and announced with sharing %j', async (shared) => {
    const { user } = renderDialog({ shared });
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    clipboard({ writeText });
    const status = screen.getByTestId('set-share-copy-status');
    expect(status).toHaveAttribute('role', 'status');
    expect(status.textContent).toBe('');

    expect(screen.getByTestId('set-share-copy')).toHaveTextContent('Copy');
    await user.click(screen.getByTestId('set-share-copy'));

    expect(writeText).toHaveBeenCalledWith(url('set-1'));
    await waitFor(() => expect(status).toHaveTextContent('Link copied.'));
    expect(screen.queryByTestId('set-share-copy-error')).not.toBeInTheDocument();
  });

  it.each([
    [
      'the clipboard rejects',
      { writeText: () => Promise.reject(new Error('denied')) },
    ],
    [
      'the clipboard throws',
      {
        writeText: () => {
          throw new Error('denied');
        },
      },
    ],
    ['there is no clipboard', undefined],
  ])('is selected for copying by hand when %s', async (_label, value) => {
    const { user } = renderDialog();
    clipboard(value);

    await user.click(screen.getByTestId('set-share-copy'));

    const error = await screen.findByTestId('set-share-copy-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('Couldn’t copy the link. Select it and copy it by hand.');
    expect(screen.getByTestId('set-share-copy-status').textContent).toBe('');
    expect(link()).toHaveValue(url('set-1'));
    expect(selection()).toEqual([0, url('set-1').length]);
  });

  it('clears the previous message before a new attempt', async () => {
    const { user } = renderDialog();
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('denied'))
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(new Promise<void>(() => {}));
    clipboard({ writeText });
    const status = screen.getByTestId('set-share-copy-status');

    await user.click(screen.getByTestId('set-share-copy'));
    await screen.findByTestId('set-share-copy-error');

    await user.click(screen.getByTestId('set-share-copy'));
    await waitFor(() => expect(status).toHaveTextContent('Link copied.'));
    expect(screen.queryByTestId('set-share-copy-error')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('set-share-copy'));
    await waitFor(() => expect(status.textContent).toBe(''));
  });
});

describe('the "Show my progress" switch', () => {
  it.each([
    [false, 'false'],
    [true, 'true'],
  ])('shows the saved value %j, with its name and hint', (shared, checked) => {
    renderDialog({ shared });

    const control = screen.getByRole('switch', { name: 'Show my progress' });
    expect(control).toBe(toggle());
    expect(control.tagName).toBe('BUTTON');
    expect(control).toHaveAttribute('aria-checked', checked);
    expect(control).toHaveAccessibleDescription(HINT);
    expect(screen.queryByTestId('set-share-progress-error')).not.toBeInTheDocument();
  });

  it.each([
    [false, true],
    [true, false],
  ])('saves at once from %j to %j and ignores clicks while saving, keeping focus', async (shared, next) => {
    fetchMock.mockReturnValue(new Promise(() => {}) as never);
    const { user, onSaving } = renderDialog({ shared });

    await user.click(toggle());

    expect(onSaving).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-busy', 'true'));
    expect(toggle()).toHaveAttribute('aria-checked', String(next));
    expect(toggle()).toHaveAttribute('aria-disabled', 'true');
    expect(toggle()).not.toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith('/sets/set-1', {
      method: 'PATCH',
      body: JSON.stringify({ shareProgress: next }),
    });

    await user.click(toggle());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(toggle()).toHaveFocus();
  });

  it('can be toggled with the keyboard', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}) as never);
    const { user } = renderDialog();

    act(() => toggle().focus());
    await user.keyboard(' ');

    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns to the saved value when the save fails and reports it', async () => {
    fetchMock.mockRejectedValue(new ApiError(403, 'no'));
    const { user, onFailed } = renderDialog();

    await user.click(toggle());

    await waitFor(() => expect(onFailed).toHaveBeenCalledWith(true));
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'false'));
    expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [true, ON_FAILED],
    [false, OFF_FAILED],
  ])('announces a failed save and says what is shared now (shared %j)', (shared, message) => {
    renderDialog({ shared, failed: true });

    const error = screen.getByTestId('set-share-progress-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error.textContent).toBe(message);
  });
});
