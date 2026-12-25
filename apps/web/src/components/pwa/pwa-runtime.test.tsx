/**
 * Tests for: PwaRuntime
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → PwaRuntime, Approach 5
 * Covers criteria: #21, #26, #28, #30 (from prd.md)
 *
 * The component starts the worker once per page load, so each test loads fresh modules.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { sendPendingLogout } from '@/lib/auth-api';
import { setStoredToken } from '@/lib/auth-token';
import { saveShell, startServiceWorker } from '@/lib/pwa/service-worker';
import { saveWantList } from '@/lib/saved-lists';

const nav = vi.hoisted(() => ({ pathname: '/dashboard' }));

vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }));
vi.mock('@/lib/auth-api', () => ({ sendPendingLogout: vi.fn(() => Promise.resolve()) }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  startServiceWorker: vi.fn(() => Promise.resolve()),
  saveShell: vi.fn(() => Promise.resolve()),
}));

const startMock = vi.mocked(startServiceWorker);
const saveShellMock = vi.mocked(saveShell);
const sendPendingLogoutMock = vi.mocked(sendPendingLogout);

function signIn() {
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

async function load() {
  const { PwaRuntime } = await import('@/components/pwa/pwa-runtime');
  const { I18nProvider, useTranslation } = await import('@/lib/i18n/i18n-context');
  const { ThemeProvider, useThemePreference } = await import('@/lib/theme/theme-context');

  function Controls() {
    const { setLocale } = useTranslation();
    const { setPreference } = useThemePreference();
    return (
      <>
        <button type="button" onClick={() => setLocale('es')}>
          Spanish
        </button>
        <button type="button" onClick={() => setPreference('dark')}>
          Dark
        </button>
      </>
    );
  }

  const tree = () => (
    <I18nProvider>
      <ThemeProvider>
        <PwaRuntime />
        <Controls />
      </ThemeProvider>
    </I18nProvider>
  );
  return { PwaRuntime, tree };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.cookie = 'ccc-theme=; max-age=0; path=/';
  document.cookie = 'ccc-locale=; max-age=0; path=/';
  nav.pathname = '/dashboard';
  startMock.mockClear();
  saveShellMock.mockClear();
  sendPendingLogoutMock.mockClear();
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('starting the worker', () => {
  it('renders nothing', async () => {
    const { PwaRuntime } = await load();

    const { container } = render(<PwaRuntime />);

    expect(container).toBeEmptyDOMElement();
  });

  it('gives a visitor who never signed in no worker', async () => {
    const { tree } = await load();

    render(tree());
    await flush();

    expect(startMock).not.toHaveBeenCalled();
    expect(saveShellMock).not.toHaveBeenCalled();
  });

  it('starts once a token is stored, and only once per page load', async () => {
    nav.pathname = '/login';
    const { tree } = await load();
    const view = render(tree());
    await flush();
    expect(startMock).not.toHaveBeenCalled();

    signIn();
    nav.pathname = '/dashboard';
    view.rerender(tree());
    await flush();
    nav.pathname = '/want-list';
    view.rerender(tree());
    await flush();

    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it('starts for a page the worker already controls', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: {} } });
    const { tree } = await load();

    render(tree());
    await flush();

    expect(startMock).toHaveBeenCalledTimes(1);
    expect(saveShellMock).toHaveBeenCalledWith('/offline', '1|en|system');
  });
});

describe('page shells', () => {
  it('saves only /offline on mount, not the list on screen', async () => {
    signIn();
    saveWantList({ setCount: 1, missing: [], upgrades: [] }, 1);
    nav.pathname = '/want-list';
    const { tree } = await load();

    render(tree());
    await flush();

    expect(saveShellMock.mock.calls).toEqual([['/offline', '1|en|system']]);
  });

  it.each([
    ['Spanish', '1|es|system'],
    ['Dark', '1|en|dark'],
  ])('after choosing %s saves /offline and the current saved list, nothing else', async (button, variant) => {
    signIn();
    saveWantList({ setCount: 1, missing: [], upgrades: [] }, 1);
    nav.pathname = '/want-list';
    const { tree } = await load();
    render(tree());
    await flush();
    saveShellMock.mockClear();

    fireEvent.click(screen.getByRole('button', { name: button }));
    await flush();

    expect([...saveShellMock.mock.calls].sort()).toEqual([
      ['/offline', variant],
      ['/want-list', variant],
    ]);
  });

  it('saves only /offline after a change on a page that is not a saved list', async () => {
    signIn();
    nav.pathname = '/catalog';
    const { tree } = await load();
    render(tree());
    await flush();
    saveShellMock.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    await flush();

    expect(saveShellMock.mock.calls).toEqual([['/offline', '1|en|dark']]);
  });
});

describe('pending logout', () => {
  it('is sent on mount and again when back online', async () => {
    const { tree } = await load();
    render(tree());
    await flush();
    expect(sendPendingLogoutMock).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(sendPendingLogoutMock).toHaveBeenCalledTimes(2);
  });

  it('is not sent on /auth pages', async () => {
    nav.pathname = '/auth/callback';
    const { tree } = await load();
    render(tree());
    await flush();

    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(sendPendingLogoutMock).not.toHaveBeenCalled();
  });
});

describe('layout', () => {
  it('mounts PwaRuntime just before SiteNav', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const layout = readFileSync(path.resolve(here, '../../app/layout.tsx'), 'utf8');

    expect(layout).toMatch(/<PwaRuntime \/>\s*<SiteNav \/>/);
  });
});
