/**
 * Tests for: lib/pwa/install-prompt
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/pwa/install-prompt.ts, Approach 6
 * Covers criteria: #8, #9 (from prd.md)
 *
 * The module holds the captured event, so each test imports a fresh copy and removes the window
 * listeners it added.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

let added: [string, EventListenerOrEventListenerObject][] = [];

beforeEach(() => {
  vi.resetModules();
  added = [];
  const original = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
    added.push([type, listener]);
    original(type, listener, options);
  });
});

afterEach(() => {
  cleanup();
  for (const [type, listener] of added) window.removeEventListener(type, listener);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'standalone');
  Reflect.deleteProperty(navigator, 'maxTouchPoints');
});

const load = () => import('@/lib/pwa/install-prompt');

function installEvent() {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' }),
  });
  return { event, prompt };
}

describe('captured install prompt', () => {
  it('suppresses the browser banner and keeps an event that fired before the hook mounted', async () => {
    const { captureInstallPrompt, useInstallPrompt } = await load();
    captureInstallPrompt();
    const { event, prompt } = installEvent();
    window.dispatchEvent(event);

    const { result } = renderHook(() => useInstallPrompt());

    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canPrompt).toBe(true);
    expect(prompt).not.toHaveBeenCalled();
  });

  it('uses an event once, and offers again only for a new one', async () => {
    const { captureInstallPrompt, useInstallPrompt } = await load();
    captureInstallPrompt();
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.canPrompt).toBe(false);
    const first = installEvent();
    act(() => {
      window.dispatchEvent(first.event);
    });
    expect(result.current.canPrompt).toBe(true);

    await act(() => result.current.prompt());

    expect(first.prompt).toHaveBeenCalledTimes(1);
    expect(result.current.canPrompt).toBe(false);
    await act(() => result.current.prompt());
    expect(first.prompt).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(installEvent().event);
    });
    expect(result.current.canPrompt).toBe(true);
  });

  it('drops the event once the app is installed', async () => {
    const { captureInstallPrompt, useInstallPrompt } = await load();
    captureInstallPrompt();
    const { result } = renderHook(() => useInstallPrompt());
    act(() => {
      window.dispatchEvent(installEvent().event);
    });

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.canPrompt).toBe(false);
  });

  it('adds its listeners once', async () => {
    const { captureInstallPrompt } = await load();

    captureInstallPrompt();
    captureInstallPrompt();

    expect(added.filter(([type]) => type === 'beforeinstallprompt')).toHaveLength(1);
  });

  it('is captured before hydration by instrumentation-client.ts, after analytics', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(path.resolve(here, '../../instrumentation-client.ts'), 'utf8');

    expect(source).toContain('captureInstallPrompt();');
    expect(source.indexOf('captureInstallPrompt();')).toBeGreaterThan(source.indexOf('initAnalytics();'));
  });
});

describe('isStandalone', () => {
  const media = (standalone: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

  it('follows the display mode', async () => {
    const { isStandalone } = await load();
    media(false);
    expect(isStandalone()).toBe(false);
    media(true);
    expect(isStandalone()).toBe(true);
  });

  it('also accepts navigator.standalone (iOS)', async () => {
    const { isStandalone } = await load();
    media(false);
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
    expect(isStandalone()).toBe(true);
  });
});

describe('isAppleMobile', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 'iPhone', 5, true],
    ['Mozilla/5.0 (iPad; CPU OS 19_0 like Mac OS X)', 'iPad', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0, false],
    ['Mozilla/5.0 (Linux; Android 16; Pixel 10)', 'Linux armv8l', 5, false],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 0, false],
  ])('%s on %s with %i touch points is %s', async (userAgent, platform, touchPoints, expected) => {
    const { isAppleMobile } = await load();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: touchPoints });

    expect(isAppleMobile()).toBe(expected);
  });
});
