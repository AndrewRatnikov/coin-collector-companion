/**
 * Tests for: OfflineView and the /offline page
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → OfflineView, route /offline
 * Covers criteria: #23, #30, #32, #34 (from prd.md)
 *
 * next/link is replaced by a non-anchor, so a list link that used it would not be an <a>.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import OfflinePage, { metadata } from '@/app/offline/page';
import { OfflineView } from '@/components/pwa/offline-view';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { readShellPaths } from '@/lib/pwa/service-worker';
import { formatSavedAt, readSetList, saveSetList, saveWantList } from '@/lib/saved-lists';

vi.mock('next/link', () => ({ default: () => <span>next-link</span> }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  readShellPaths: vi.fn(),
}));

const readShellPathsMock = vi.mocked(readShellPaths);

const NOW = new Date(2026, 9, 1, 12, 0, 0).getTime();
const T0 = new Date(2026, 8, 20, 9, 5, 0).getTime();
const T1 = new Date(2026, 8, 21, 10, 30, 0).getTime();
const T2 = new Date(2026, 8, 22, 18, 45, 0).getTime();
const EMPTY = 'No want lists are saved on this device. Open one while you’re online to save it.';
const GAPS = { setId: 'x', ownedCount: 0, totalCount: 0, completionPercent: 0, minGrade: null, slots: [] };

function signIn(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

function seed() {
  saveWantList({ setCount: 1, missing: [], upgrades: [] }, T0);
  vi.setSystemTime(NOW + 1000);
  saveSetList('a', { name: 'Older set', gaps: GAPS }, T1);
  vi.setSystemTime(NOW + 2000);
  saveSetList('b', { name: 'Newer set', gaps: GAPS }, T2);
}

beforeEach(() => {
  localStorage.clear();
  signIn('user-1');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  readShellPathsMock.mockReset();
  readShellPathsMock.mockResolvedValue(['/offline', '/want-list', '/sets/a/missing', '/sets/b/missing']);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('OfflineView', () => {
  it('links the combined list first, then sets by last opened, each with its saved time', async () => {
    seed();

    render(<OfflineView />);

    const links = await screen.findAllByTestId('offline-list-link');
    expect(screen.getByTestId('offline-list').tagName).toBe('UL');
    expect(links.map((l) => l.tagName)).toEqual(['A', 'A', 'A']);
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/want-list', '/sets/b/missing', '/sets/a/missing']);
    expect(links[0]?.textContent).toContain('Want list');
    expect(links[1]?.textContent).toContain('Newer set');
    expect(links[2]?.textContent).toContain('Older set');
    const dates = screen.getAllByTestId('offline-list-date').map((d) => d.textContent);
    expect(dates).toEqual([T0, T2, T1].map((time) => `Saved ${formatSavedAt(time, 'en')}`));
    expect(screen.queryByTestId('offline-list-empty')).not.toBeInTheDocument();
    const page = screen.getByTestId('offline-page');
    expect(page.tagName).toBe('MAIN');
    expect(page).toHaveTextContent('Saved want lists');
    expect(page).toHaveTextContent('You can read these lists without a connection.');
  });

  it('leaves out a list with no stored shell, without deleting its copy', async () => {
    seed();
    readShellPathsMock.mockResolvedValue(['/offline', '/sets/a/missing']);

    render(<OfflineView />);

    const links = await screen.findAllByTestId('offline-list-link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/sets/a/missing']);
    expect(readSetList('b')).not.toBeNull();
  });

  it('says nothing is saved when there is nothing to open', async () => {
    seed();
    readShellPathsMock.mockResolvedValue(['/offline']);

    render(<OfflineView />);

    expect(await screen.findByTestId('offline-list-empty')).toHaveTextContent(EMPTY);
    expect(screen.queryByTestId('offline-list')).not.toBeInTheDocument();
  });

  it.each([
    ['signed out', () => clearStoredToken()],
    ['another account', () => signIn('user-2')],
  ])('shows no lists when %s', async (_label, change) => {
    seed();
    change();

    render(<OfflineView />);

    expect(await screen.findByTestId('offline-list-empty')).toBeInTheDocument();
    expect(screen.queryAllByTestId('offline-list-link')).toHaveLength(0);
  });

  it('shows neither the list nor the empty text before the shells are read', () => {
    seed();
    readShellPathsMock.mockReturnValue(new Promise(() => {}));

    render(<OfflineView />);

    expect(screen.getByTestId('offline-page')).toBeInTheDocument();
    expect(screen.queryByTestId('offline-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('offline-list-empty')).not.toBeInTheDocument();
  });

  it('is in Spanish with Spanish dates', async () => {
    seed();

    render(
      <I18nProvider initialLocale="es">
        <OfflineView />
      </I18nProvider>,
    );

    const dates = await screen.findAllByTestId('offline-list-date');
    expect(dates[0]?.textContent).toBe(`Guardada el ${formatSavedAt(T0, 'es')}`);
    expect(screen.getByTestId('offline-page')).toHaveTextContent('Listas de faltantes guardadas');
    expect(screen.getByTestId('offline-page')).toHaveTextContent('Puedes leer estas listas sin conexión.');
  });
});

describe('/offline route', () => {
  it('renders the view and is not indexed', async () => {
    render(<OfflinePage />);

    await waitFor(() => expect(screen.getByTestId('offline-list-empty')).toBeInTheDocument());
    expect(screen.getByTestId('offline-page')).toBeInTheDocument();
    expect(metadata.robots).toMatchObject({ index: false });
  });
});
