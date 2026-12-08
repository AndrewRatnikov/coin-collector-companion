/**
 * Tests for: SetSourceUpdatesPanel (the "N new coins in Source" panel on /sets/[id])
 * Contract source: runs/run_20261207_224401/plan.md § Interface Contract → Component: SetSourceUpdatesPanel,
 *                  Web hooks, Web API, i18n keys, Analytics
 * Covers criteria: #18 (hidden while loading / on error / source null / coins []), #19 (copy, one/other),
 *                  #20 (Add all, Review, row Add / Not for this set, disabled while pending, list updates),
 *                  #21 (failed PATCH: inline error, refetch, hide when the refetch is empty or fails),
 *                  #23 (Spanish strings incl. plural), #24 (one analytics event per successful PATCH, none on
 *                  failure), #25 (from runs/run_20261207_224401/prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * Renders the real panel with its real hooks inside a QueryClientProvider (retry off). The API module and
 * analytics are mocked with vi.mock, so no network call is made. A small in-memory "server" answers GET and
 * PATCH so the refetches the hooks trigger see the same state the PATCH produced.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { ApplySetSourceUpdatesRequest, CatalogCoin, SetSourceUpdates } from '@coin-collector/shared';
import { SetSourceUpdatesPanel } from '@/components/sets/set-source-updates-panel';
import { ApiError } from '@/lib/api-client';
import { track } from '@/lib/analytics';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { applySetSourceUpdates, getSetSourceUpdates } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({
  getSetSourceUpdates: vi.fn(),
  applySetSourceUpdates: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
}));

const getMock = vi.mocked(getSetSourceUpdates);
const applyMock = vi.mocked(applySetSourceUpdates);
const trackMock = vi.mocked(track);

function coin(overrides: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'coin-lviv',
    country: 'Ukraine',
    denomination: '10 Hryvnias',
    year: 2025,
    mintMark: '',
    variety: 'We Are Strong. We Are Together: Lviv Oblast',
    name: 'Ukraine Commemorative 10 Hryvnias',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

const LVIV = coin();
const TERNOPIL = coin({ id: 'coin-ternopil', variety: 'We Are Strong. We Are Together: Ternopil Oblast' });
const WHEAT = coin({
  id: 'coin-wheat',
  country: 'United States',
  denomination: '1 Cent',
  year: 1943,
  mintMark: 'S',
  variety: '',
  name: 'Lincoln Wheat Cent',
});

const SOURCE_NAME = 'We Are Strong. We Are Together';
const CANONICAL = { type: 'canonical' as const, id: 'canon-1', name: SOURCE_NAME };
const USER_SOURCE = { type: 'user' as const, id: 'set-9', name: "Bob's Mixed Set" };

let server: SetSourceUpdates;

/** GET answers the current state; PATCH removes the sent ids and returns the new state. */
function installServer(initial: SetSourceUpdates) {
  server = initial;
  getMock.mockImplementation(async () => server);
  applyMock.mockImplementation(async (_id: string, body: ApplySetSourceUpdatesRequest) => {
    const sent = new Set([...(body.add ?? []), ...(body.dismiss ?? [])]);
    server = { ...server, coins: server.coins.filter((c) => !sent.has(c.id)) };
    return server;
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPanel(locale: 'en' | 'es' = 'en') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale={locale}>
        <SetSourceUpdatesPanel setId="set-1" />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function openReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId('set-source-updates-review'));
  return screen.getByTestId('set-source-updates-list');
}

describe('SetSourceUpdatesPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    getMock.mockReset();
    applyMock.mockReset();
    trackMock.mockReset();
  });

  describe('hidden states (criterion #18)', () => {
    it('renders nothing while the request is loading', async () => {
      getMock.mockReturnValue(new Promise<SetSourceUpdates>(() => undefined));
      const { container } = renderPanel();
      await settle();

      expect(getMock).toHaveBeenCalledWith('set-1');
      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      expect(container).toBeEmptyDOMElement();
    });

    it('renders nothing when there are no new coins', async () => {
      installServer({ source: CANONICAL, coins: [] });
      const { container } = renderPanel();
      await waitFor(() => {
        expect(getMock).toHaveBeenCalled();
      });
      await settle();

      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      expect(container).toBeEmptyDOMElement();
    });

    it('renders nothing when the source is null', async () => {
      installServer({ source: null, coins: [] });
      const { container } = renderPanel();
      await waitFor(() => {
        expect(getMock).toHaveBeenCalled();
      });
      await settle();

      expect(container).toBeEmptyDOMElement();
    });

    it('renders nothing when the request fails', async () => {
      getMock.mockRejectedValue(new ApiError(500, 'boom'));
      const { container } = renderPanel();
      await waitFor(() => {
        expect(getMock).toHaveBeenCalled();
      });
      await settle();

      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('summary (criterion #19)', () => {
    it('reads "3 new coins in <source>" with the source name in an <em>', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL, WHEAT] });
      renderPanel();

      const panel = await screen.findByTestId('set-source-updates');
      expect(panel.tagName).toBe('SECTION');
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe(`3 new coins in ${SOURCE_NAME}`);
      const source = screen.getByTestId('set-source-updates-source');
      expect(source.tagName).toBe('EM');
      expect(source.textContent).toBe(SOURCE_NAME);
      expect(screen.getByTestId('set-source-updates-add-all')).toHaveTextContent('Add all');
      expect(screen.getByTestId('set-source-updates-review')).toHaveTextContent('Review');
      expect(screen.getByTestId('set-source-updates-review')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('set-source-updates-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-source-updates-error')).not.toBeInTheDocument();
    });

    it('uses the singular for one coin and shows a user-set source name as stored', async () => {
      installServer({ source: USER_SOURCE, coins: [TERNOPIL] });
      renderPanel();

      await screen.findByTestId('set-source-updates');
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe("1 new coin in Bob's Mixed Set");
    });
  });

  describe('Add all (criteria #20, #24)', () => {
    it('sends every listed id in add, hides the panel when nothing is left, and tracks one event', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL, WHEAT] });
      const user = userEvent.setup();
      renderPanel();

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      await waitFor(() => {
        expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      });
      expect(applyMock).toHaveBeenCalledTimes(1);
      expect(applyMock.mock.calls[0][0]).toBe('set-1');
      expect(applyMock.mock.calls[0][1]).toEqual({ add: ['coin-lviv', 'coin-ternopil', 'coin-wheat'] });
      expect(trackMock).toHaveBeenCalledTimes(1);
      expect(trackMock).toHaveBeenCalledWith('set_source_updates_applied', {
        added: 3,
        dismissed: 0,
        sourceType: 'canonical',
      });
    });
  });

  describe('Review list (criterion #20)', () => {
    it('toggles a list with one row per coin in response order, with title and year-mint subtitle', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, WHEAT] });
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      const review = screen.getByTestId('set-source-updates-review');
      expect(review).toHaveAttribute('aria-expanded', 'true');
      expect(review.getAttribute('aria-controls')).toBe(list.id);
      expect(list.id).not.toBe('');

      const rows = within(list).getAllByTestId('set-source-updates-row');
      expect(rows.map((r) => r.getAttribute('data-coin-id'))).toEqual(['coin-lviv', 'coin-wheat']);
      expect(within(rows[0]).getByTestId('set-source-updates-row-title')).toHaveTextContent('Lviv Oblast');
      expect(within(rows[0]).getByTestId('set-source-updates-row-subtitle')).toHaveTextContent('2025');
      expect(within(rows[1]).getByTestId('set-source-updates-row-title')).toHaveTextContent('Lincoln Wheat Cent');
      expect(within(rows[1]).getByTestId('set-source-updates-row-subtitle')).toHaveTextContent('1943-S');

      const add = within(rows[0]).getByTestId('set-source-updates-row-add');
      const dismiss = within(rows[0]).getByTestId('set-source-updates-row-dismiss');
      expect(add).toHaveTextContent('Add');
      expect(add).toHaveAttribute('aria-label', 'Add Lviv Oblast');
      expect(dismiss).toHaveTextContent('Not for this set');
      expect(dismiss).toHaveAttribute('aria-label', 'Not for this set: Lviv Oblast');

      await user.click(review);
      expect(review).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('set-source-updates-list')).not.toBeInTheDocument();
    });

    it('row Add sends { add: [id] }, the row leaves the list and the count drops', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL, WHEAT] });
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      const rows = within(list).getAllByTestId('set-source-updates-row');
      await user.click(within(rows[1]).getByTestId('set-source-updates-row-add'));

      await waitFor(() => {
        expect(screen.getAllByTestId('set-source-updates-row')).toHaveLength(2);
      });
      expect(applyMock.mock.calls[0][1]).toEqual({ add: ['coin-ternopil'] });
      expect(
        screen.getAllByTestId('set-source-updates-row').map((r) => r.getAttribute('data-coin-id')),
      ).toEqual(['coin-lviv', 'coin-wheat']);
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe(`2 new coins in ${SOURCE_NAME}`);
      expect(trackMock).toHaveBeenCalledTimes(1);
      expect(trackMock).toHaveBeenCalledWith('set_source_updates_applied', {
        added: 1,
        dismissed: 0,
        sourceType: 'canonical',
      });
    });

    it('row Not for this set sends { dismiss: [id] } and tracks a dismissal with the user source type', async () => {
      installServer({ source: USER_SOURCE, coins: [LVIV, TERNOPIL] });
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      const rows = within(list).getAllByTestId('set-source-updates-row');
      await user.click(within(rows[0]).getByTestId('set-source-updates-row-dismiss'));

      await waitFor(() => {
        expect(screen.getAllByTestId('set-source-updates-row')).toHaveLength(1);
      });
      expect(applyMock.mock.calls[0][1]).toEqual({ dismiss: ['coin-lviv'] });
      expect(screen.getByTestId('set-source-updates-row')).toHaveAttribute('data-coin-id', 'coin-ternopil');
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe("1 new coin in Bob's Mixed Set");
      expect(trackMock).toHaveBeenCalledWith('set_source_updates_applied', {
        added: 0,
        dismissed: 1,
        sourceType: 'user',
      });
    });

    it('dismissing the last coin hides the panel', async () => {
      installServer({ source: CANONICAL, coins: [WHEAT] });
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      await user.click(within(list).getByTestId('set-source-updates-row-dismiss'));

      await waitFor(() => {
        expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      });
      expect(applyMock.mock.calls[0][1]).toEqual({ dismiss: ['coin-wheat'] });
    });
  });

  describe('pending (criterion #20)', () => {
    it('disables Add all, Add and Not for this set while a PATCH is pending, but not Review', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL] });
      const pending = deferred<SetSourceUpdates>();
      applyMock.mockImplementation(() => pending.promise);
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      const rows = within(list).getAllByTestId('set-source-updates-row');
      await user.click(within(rows[0]).getByTestId('set-source-updates-row-add'));

      await waitFor(() => {
        expect(screen.getByTestId('set-source-updates-add-all')).toBeDisabled();
      });
      for (const button of screen.getAllByTestId('set-source-updates-row-add')) expect(button).toBeDisabled();
      for (const button of screen.getAllByTestId('set-source-updates-row-dismiss')) expect(button).toBeDisabled();
      expect(screen.getByTestId('set-source-updates-review')).toBeEnabled();

      server = { source: CANONICAL, coins: [TERNOPIL] };
      await act(async () => {
        pending.resolve(server);
        await pending.promise;
      });

      await waitFor(() => {
        expect(screen.getByTestId('set-source-updates-add-all')).toBeEnabled();
      });
      expect(screen.getByTestId('set-source-updates-row-add')).toBeEnabled();
      expect(screen.getByTestId('set-source-updates-row-dismiss')).toBeEnabled();
    });
  });

  describe('failed PATCH (criteria #21, #24)', () => {
    it('keeps the panel, shows an inline alert, refetches the list and sends no event', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL] });
      applyMock.mockRejectedValue(new ApiError(400, 'Only coins newly added to this set’s source'));
      const user = userEvent.setup();
      renderPanel();

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      const alert = await screen.findByTestId('set-source-updates-error');
      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert.textContent).toBe('Couldn’t update this set. Try again.');
      await waitFor(() => {
        expect(getMock).toHaveBeenCalledTimes(2);
      });
      expect(screen.getByTestId('set-source-updates')).toBeInTheDocument();
      expect(screen.getByTestId('set-source-updates-add-all')).toBeEnabled();
      expect(trackMock).not.toHaveBeenCalled();
    });

    it('shows the refetched list after a failure', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL, WHEAT] });
      applyMock.mockImplementation(async () => {
        // Another tab already added Lviv: the list is stale.
        server = { source: CANONICAL, coins: [TERNOPIL, WHEAT] };
        throw new ApiError(400, 'stale');
      });
      const user = userEvent.setup();
      renderPanel();

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      await waitFor(() => {
        expect(screen.getByTestId('set-source-updates-summary').textContent).toBe(`2 new coins in ${SOURCE_NAME}`);
      });
      expect(screen.getByTestId('set-source-updates-error')).toBeInTheDocument();
    });

    it('hides the panel when the refetch after a failure returns no coins', async () => {
      installServer({ source: CANONICAL, coins: [LVIV] });
      applyMock.mockImplementation(async () => {
        server = { source: CANONICAL, coins: [] };
        throw new ApiError(400, 'stale');
      });
      const user = userEvent.setup();
      renderPanel();

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      await waitFor(() => {
        expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      });
      expect(trackMock).not.toHaveBeenCalled();
    });

    it('hides the panel when the refetch after a failure also fails', async () => {
      installServer({ source: CANONICAL, coins: [LVIV] });
      applyMock.mockImplementation(async () => {
        getMock.mockRejectedValue(new Error('network down'));
        throw new Error('network down');
      });
      const user = userEvent.setup();
      renderPanel();

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      await waitFor(() => {
        expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      });
    });

    it('clears the error when a later attempt succeeds', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL] });
      const succeed = applyMock.getMockImplementation();
      applyMock.mockRejectedValueOnce(new ApiError(500, 'boom'));
      if (succeed) applyMock.mockImplementation(succeed);
      const user = userEvent.setup();
      renderPanel();

      const list = await openReview(user);
      await user.click(within(list).getAllByTestId('set-source-updates-row-add')[0]);
      await screen.findByTestId('set-source-updates-error');

      await user.click(screen.getAllByTestId('set-source-updates-row-add')[0]);

      await waitFor(() => {
        expect(screen.queryByTestId('set-source-updates-error')).not.toBeInTheDocument();
      });
      expect(trackMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Spanish (criterion #23)', () => {
    it('renders the plural, buttons and row labels in Spanish', async () => {
      installServer({ source: CANONICAL, coins: [LVIV, TERNOPIL, WHEAT] });
      const user = userEvent.setup();
      renderPanel('es');

      await screen.findByTestId('set-source-updates');
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe(
        `3 monedas nuevas en ${SOURCE_NAME}`,
      );
      expect(screen.getByTestId('set-source-updates-add-all')).toHaveTextContent('Añadir todas');
      expect(screen.getByTestId('set-source-updates-review')).toHaveTextContent('Revisar');

      const list = await openReview(user);
      const row = within(list).getAllByTestId('set-source-updates-row')[0];
      expect(within(row).getByTestId('set-source-updates-row-add')).toHaveTextContent('Añadir');
      expect(within(row).getByTestId('set-source-updates-row-add')).toHaveAttribute('aria-label', 'Añadir Lviv Oblast');
      expect(within(row).getByTestId('set-source-updates-row-dismiss')).toHaveTextContent('No para esta colección');
    });

    it('renders the singular in Spanish', async () => {
      installServer({ source: CANONICAL, coins: [LVIV] });
      renderPanel('es');

      await screen.findByTestId('set-source-updates');
      expect(screen.getByTestId('set-source-updates-summary').textContent).toBe(`1 moneda nueva en ${SOURCE_NAME}`);
    });

    it('shows the Spanish error after a failed PATCH', async () => {
      installServer({ source: CANONICAL, coins: [LVIV] });
      applyMock.mockRejectedValue(new ApiError(500, 'boom'));
      const user = userEvent.setup();
      renderPanel('es');

      await user.click(await screen.findByTestId('set-source-updates-add-all'));

      expect((await screen.findByTestId('set-source-updates-error')).textContent).toBe(
        'No se pudo actualizar la colección. Inténtalo de nuevo.',
      );
    });
  });
});
