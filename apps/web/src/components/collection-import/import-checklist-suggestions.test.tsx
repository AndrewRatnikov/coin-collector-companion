/**
 * Tests for: ImportChecklistSuggestions (the Done cards)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract
 *                  (Component: ImportChecklistSuggestions)
 * Covers criteria: #32, #33, #34, #36, #40
 *
 * CONTRACT_GAP: whether `import-checklists-skeleton` marks the group or each of the 3 card skeletons is not specified.
 *
 * user-sets-api, analytics and next/navigation are mocked; no network.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ChecklistProgressItem, UserSetSummary } from '@coin-collector/shared';
import { ImportChecklistSuggestions } from '@/components/collection-import/import-checklist-suggestions';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import en from '@/lib/i18n/locales/en';
import { createSet, getChecklistProgress } from '@/lib/user-sets-api';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

vi.mock('@/lib/user-sets-api', () => ({
  getChecklistProgress: vi.fn(),
  createSet: vi.fn(),
}));

const progressMock = vi.mocked(getChecklistProgress);
const createSetMock = vi.mocked(createSet);

function item(id: string, ownedCount: number, overrides: Partial<ChecklistProgressItem> = {}): ChecklistProgressItem {
  return { id, name: `List ${id}`, ownedCount, coinCount: 2000, yourSetId: null, ...overrides };
}

const many = (total: number) => Array.from({ length: total }, (_, i) => item(`c${i}`, total - i));

function renderCards(isDesktop = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <ImportChecklistSuggestions isDesktop={isDesktop} />
    </QueryClientProvider>,
  );
  return { ...view, user: userEvent.setup() };
}

const cards = () => screen.getAllByTestId('import-checklist-card');
const cardIds = () => cards().map((el) => el.getAttribute('data-checklist-id'));

beforeEach(() => {
  pushMock.mockReset();
  vi.mocked(track).mockReset();
  progressMock.mockReset();
  createSetMock.mockReset();
});

describe('loading and failure', () => {
  it('shows three card skeletons while loading', () => {
    progressMock.mockReturnValue(new Promise(() => undefined));
    renderCards();

    const wrappers = screen.getAllByTestId('import-checklists-skeleton');
    const skeletons = wrappers.length > 1 ? wrappers : screen.getAllByTestId('skeleton');
    expect(skeletons).toHaveLength(3);
    expect(screen.queryByTestId('import-checklist-card')).not.toBeInTheDocument();
  });

  it.each([
    ['fails', () => progressMock.mockRejectedValue(new ApiError(404, 'Not Found'))],
    ['is empty', () => progressMock.mockResolvedValue([])],
  ])('renders nothing when the request %s', async (_name, arrange) => {
    arrange();
    const { container } = renderCards();

    await waitFor(() => {
      expect(screen.queryByTestId('import-checklists-skeleton')).not.toBeInTheDocument();
    });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('cards', () => {
  it('sorts them by owned count, then name, with the title and intro', async () => {
    progressMock.mockResolvedValue([item('b', 2, { name: 'Zulu' }), item('a', 2, { name: 'Alpha' }), item('z', 1234)]);
    renderCards();

    expect(await screen.findByTestId('import-checklists-title')).toHaveTextContent(
      'Your coins already start 3 checklists',
    );
    expect(screen.getByTestId('import-checklists-intro')).toHaveTextContent(
      'Start one to see exactly which coins are missing. Ownership carries across sets.',
    );
    expect(cardIds()).toEqual(['z', 'a', 'b']);
    expect(within(cards()[0]).getByTestId('import-checklist-owned')).toHaveTextContent('You own 1,234 of 2,000');
    expect(within(cards()[1]).getByTestId('import-checklist-owned')).toHaveTextContent('You own 2 of 2,000');
    expect(within(cards()[1]).getByTestId('import-checklist-name')).toHaveTextContent('Alpha');
    expect(within(cards()[0]).getByTestId('import-checklist-progress')).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses the singular for one checklist', async () => {
    progressMock.mockResolvedValue([item('a', 1)]);
    renderCards();

    expect(await screen.findByTestId('import-checklists-title')).toHaveTextContent(
      /^Your coins already start 1 checklist$/,
    );
  });

  it('offers Open your set for a cloned checklist and Start this set otherwise', async () => {
    progressMock.mockResolvedValue([item('cloned', 5, { yourSetId: 'set-7' }), item('fresh', 1)]);
    renderCards();
    await screen.findByTestId('import-checklists');

    const [cloned, fresh] = cards();
    expect(within(cloned).getByTestId('import-checklist-in-sets')).toHaveTextContent('· already in your sets');
    const open = within(cloned).getByTestId('import-checklist-open');
    expect(open).toHaveTextContent('Open your set');
    expect(open).toHaveAttribute('href', '/sets/set-7');
    expect(within(cloned).queryByTestId('import-checklist-start')).not.toBeInTheDocument();
    expect(within(fresh).getByTestId('import-checklist-start')).toHaveTextContent('Start this set');
    expect(within(fresh).queryByTestId('import-checklist-in-sets')).not.toBeInTheDocument();
    expect(within(fresh).queryByTestId('import-checklist-open')).not.toBeInTheDocument();
  });

  it('styles only the first card button as primary', async () => {
    progressMock.mockResolvedValue(many(3));
    renderCards();
    await screen.findByTestId('import-checklists');

    const [first, second, third] = screen.getAllByTestId('import-checklist-start');
    expect(second.className).toBe(third.className);
    expect(first.className).not.toBe(second.className);
  });

  it.each([
    [false, 8, 3, 'Show 5 more checklists'],
    [false, 4, 3, 'Show 1 more checklist'],
    [true, 9, 6, 'Show 3 more checklists'],
  ])('desktop %s: %i checklists show %i first', async (isDesktop, total, initial, label) => {
    progressMock.mockResolvedValue(many(total));
    const { user } = renderCards(isDesktop);
    await screen.findByTestId('import-checklists');
    expect(cards()).toHaveLength(initial);
    const more = screen.getByTestId('import-checklists-more');
    expect(more).toHaveTextContent(label);

    await user.click(more);

    expect(cards()).toHaveLength(total);
    expect(screen.queryByTestId('import-checklists-more')).not.toBeInTheDocument();
  });

  it('has no Show more when all fit', async () => {
    progressMock.mockResolvedValue(many(3));
    renderCards();
    await screen.findByTestId('import-checklists');

    expect(screen.queryByTestId('import-checklists-more')).not.toBeInTheDocument();
  });
});

describe('Start this set', () => {
  it.each([0, 1])('clones checklist %i, records set_cloned and opens the new set', async (index) => {
    const list = [item('a', 5, { coinCount: 142 }), item('b', 3, { coinCount: 24 })];
    progressMock.mockResolvedValue(list);
    createSetMock.mockResolvedValue({ id: `new-${index}` } as UserSetSummary);
    const { user } = renderCards();
    await screen.findByTestId('import-checklists');

    await user.click(screen.getAllByTestId('import-checklist-start')[index]);

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(`/sets/new-${index}`);
    });
    expect(createSetMock).toHaveBeenCalledWith({
      name: list[index].name,
      cloneFrom: { type: 'canonical', id: list[index].id },
    });
    expect(track).toHaveBeenCalledWith('set_cloned', { source: 'canonical', coin_count: list[index].coinCount });
    expect(track).toHaveBeenCalledTimes(1);
  });

  it.each([
    [new ApiError(400, 'Name is taken'), 'Name is taken'],
    [new ApiError(500, ''), en['setNew.defaultError']],
  ])('stays with an alert on the card when it fails (%s)', async (error, message) => {
    progressMock.mockResolvedValue(many(2));
    createSetMock.mockRejectedValue(error);
    const { user } = renderCards();
    await screen.findByTestId('import-checklists');

    await user.click(screen.getAllByTestId('import-checklist-start')[1]);

    const alert = await screen.findByTestId('import-checklist-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(message);
    expect(cards()[1]).toContainElement(alert);
    expect(pushMock).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });
});
