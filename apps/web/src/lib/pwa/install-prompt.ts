import { useSyncExternalStore } from 'react';

/** Chromium only, so it isn't in lib.dom. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

let captured: BeforeInstallPromptEvent | null = null;
let listening = false;
const subscribers = new Set<() => void>();

function setCaptured(event: BeforeInstallPromptEvent | null): void {
  captured = event;
  for (const notify of subscribers) notify();
}

/** Called before hydration (instrumentation-client.ts), so an early event isn't missed. */
export function captureInstallPrompt(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    // No browser banner: Settings offers the install instead.
    event.preventDefault();
    setCaptured(event as BeforeInstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setCaptured(null));
}

function subscribe(onChange: () => void): () => void {
  subscribers.add(onChange);
  return () => {
    subscribers.delete(onChange);
  };
}

async function promptOnce(): Promise<void> {
  const event = captured;
  if (!event) return;
  // The browser allows one prompt() per event.
  setCaptured(null);
  try {
    await event.prompt();
  } catch {
    // The browser refused to show it; a new event offers it again.
  }
}

export function useInstallPrompt(): { canPrompt: boolean; prompt: () => Promise<void> } {
  const canPrompt = useSyncExternalStore(
    subscribe,
    () => captured !== null,
    () => false,
  );
  return { canPrompt, prompt: promptOnce };
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return true;
  // iPadOS calls itself a Mac; a real Mac has no touch screen.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}
