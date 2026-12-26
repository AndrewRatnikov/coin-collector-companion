/**
 * Tests for: SetCirculationSwitch, alone and inside SetActionsMenu
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (SetCirculationSwitch,
 *                  SetActionsMenu circulationSwitch)
 * Covers criteria: #14, #15, #31
 *
 * CONTRACT_GAPS: none
 */

import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserSetSummary } from '@coin-collector/shared';
import { SetActionsMenu } from '@/components/sets/set-actions-menu';
import { SetCirculationSwitch } from '@/components/sets/set-circulation-switch';
import { updateSetCirculationOnly } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({ updateSetCirculationOnly: vi.fn() }));

const apiMock = vi.mocked(updateSetCirculationOnly);

const SUMMARY: UserSetSummary = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  minGrade: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function deferred() {
  let resolve!: (value: UserSetSummary) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<UserSetSummary>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(checked = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const handlers = { onSaving: vi.fn(), onSaved: vi.fn(), onFailed: vi.fn() };
  const element = (value: boolean, key = 'a'): ReactNode => (
    <QueryClientProvider client={client}>
      <SetCirculationSwitch key={key} setId="set-1" checked={value} {...handlers} />
    </QueryClientProvider>
  );
  const utils = render(element(checked));
  return { ...utils, ...handlers, element };
}

const toggle = () => screen.getByTestId('set-editor-circulation-only');

beforeEach(() => {
  apiMock.mockReset();
});

describe('SetCirculationSwitch', () => {
  it('is a named menu checkbox with a description', () => {
    setup(false);

    expect(screen.getByRole('menuitemcheckbox', { name: 'Circulation coins only' })).toBe(toggle());
    expect(toggle()).toHaveAttribute('tabindex', '-1');
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(toggle()).not.toHaveAttribute('aria-busy');
    expect(toggle()).toHaveAccessibleDescription('Coins sold only to collectors stay in the set but don’t count.');
  });

  it('is checked when the set has the switch on', () => {
    setup(true);

    expect(toggle()).toHaveAttribute('aria-checked', 'true');
  });

  it.each([false, true])('from %j saves the opposite and shows it while busy', async (checked) => {
    const request = deferred();
    apiMock.mockReturnValue(request.promise);
    const user = userEvent.setup();
    const { onSaving, onSaved, onFailed } = setup(checked);

    await user.click(toggle());

    expect(onSaving).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-busy', 'true'));
    expect(toggle()).toHaveAttribute('aria-checked', String(!checked));
    expect(apiMock).toHaveBeenCalledWith('set-1', !checked);

    await user.click(toggle());
    expect(apiMock).toHaveBeenCalledTimes(1);

    request.resolve(SUMMARY);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(!checked));
    await waitFor(() => expect(toggle()).not.toHaveAttribute('aria-busy'));
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('goes back to the saved value when the save fails', async () => {
    const request = deferred();
    apiMock.mockReturnValue(request.promise);
    const user = userEvent.setup();
    const { onSaved, onFailed } = setup(false);

    await user.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    request.reject(new Error('boom'));

    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'false'));
    expect(toggle()).not.toHaveAttribute('aria-busy');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('is still busy with the chosen value after being closed and opened mid-save', async () => {
    apiMock.mockReturnValue(deferred().promise);
    const user = userEvent.setup();
    const { rerender, element } = setup(false);

    await user.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-busy', 'true'));
    rerender(element(false, 'b'));

    expect(toggle()).toHaveAttribute('aria-busy', 'true');
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
  });
});

describe('SetActionsMenu circulationSwitch', () => {
  const renderMenu = (withSwitch: boolean) =>
    render(
      <SetActionsMenu
        onRename={vi.fn()}
        onDelete={vi.fn()}
        onDownloadMissing={vi.fn()}
        printMissingHref="/sets/set-1/missing"
        nothingMissing={false}
        minGrade={null}
        onMinGradeChange={vi.fn()}
        circulationSwitch={
          withSwitch ? (
            <button type="button" role="menuitemcheckbox" aria-checked="false" tabIndex={-1}>
              slot
            </button>
          ) : undefined
        }
      />,
    );

  it('puts the switch between the minimum grade and Delete', async () => {
    const user = userEvent.setup();
    renderMenu(true);
    await user.click(screen.getByTestId('set-editor-actions-trigger'));

    const item = screen.getByRole('menuitemcheckbox');
    const grade = screen.getByTestId('set-editor-min-grade');
    const remove = screen.getByTestId('set-editor-delete-button');
    expect(grade.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(item.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reaches the switch with the arrow keys', async () => {
    const user = userEvent.setup();
    renderMenu(true);
    await user.click(screen.getByTestId('set-editor-actions-trigger'));

    await user.keyboard('{End}{ArrowUp}');

    expect(screen.getByRole('menuitemcheckbox')).toHaveFocus();
  });

  it('renders no checkbox item without the prop', async () => {
    const user = userEvent.setup();
    renderMenu(false);
    await user.click(screen.getByTestId('set-editor-actions-trigger'));

    expect(screen.getByTestId('set-editor-delete-button')).toBeInTheDocument();
    expect(screen.queryByRole('menuitemcheckbox')).not.toBeInTheDocument();
  });
});
