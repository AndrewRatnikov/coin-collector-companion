'use client';

import { useEffect, useRef, useState } from 'react';
import { refreshAccessToken } from '@/lib/auth-api';
import { getStoredToken } from '@/lib/auth-token';

export interface CoinAiDescriptionLabels {
  button: string;
  loading: string;
  stop: string;
  error: string;
}

type Status = 'idle' | 'loading' | 'streaming' | 'error';

// Plain fetch, not apiFetch: apiFetch parses the whole body as JSON, and this one is a text stream.
function requestDescription(coinId: string, signal: AbortSignal): Promise<Response> {
  const token = getStoredToken();
  return fetch(`${process.env.NEXT_PUBLIC_API_URL}/ai/coins/${coinId}/description`, {
    method: 'POST',
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal,
  });
}

/**
 * "Describe this coin": streams a short AI description and shows the text as it arrives. Stop keeps
 * the text received so far. Renders nothing unless NEXT_PUBLIC_AI_FEATURES is 1.
 */
export function CoinAiDescription({ coinId, labels }: { coinId: string; labels: CoinAiDescriptionLabels }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const abortRef = useRef<AbortController | null>(null);

  // Leaving the page cancels the request.
  useEffect(() => () => abortRef.current?.abort(), []);

  if (process.env.NEXT_PUBLIC_AI_FEATURES !== '1') return null;

  async function generate() {
    const controller = new AbortController();
    abortRef.current = controller;
    setText('');
    setStatus('loading');

    try {
      let res = await requestDescription(coinId, controller.signal);
      if (res.status === 401) {
        // Access tokens are short-lived: refresh once and retry, as apiFetch does.
        await refreshAccessToken();
        res = await requestDescription(coinId, controller.signal);
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let received = '';
      while (true) {
        const { done, value } = await reader.read();
        // Decoded here, not inside a setText updater: the decoder keeps state between chunks, and
        // React may run an updater twice.
        received += done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (received !== '') {
          setText(received);
          setStatus('streaming');
        }
        if (done) break;
      }
      // A model failure after the 200 was sent ends the stream early, possibly with no text at all.
      if (received === '') throw new Error('Empty description');
      setStatus('idle');
    } catch {
      setStatus(controller.signal.aborted ? 'idle' : 'error');
    } finally {
      abortRef.current = null;
    }
  }

  const busy = status === 'loading' || status === 'streaming';

  return (
    <section data-testid="coin-ai-description" className="flex flex-col items-start gap-3">
      <button
        type="button"
        data-testid="coin-ai-description-button"
        onClick={busy ? () => abortRef.current?.abort() : generate}
        className="min-h-11 cursor-pointer rounded-[var(--radius-md)] border border-neutral-300 bg-card px-4 text-sm font-medium text-text hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
      >
        {busy ? labels.stop : labels.button}
      </button>
      {status === 'loading' && (
        <p role="status" className="text-sm text-neutral-700">
          {labels.loading}
        </p>
      )}
      {text !== '' && (
        <p
          data-testid="coin-ai-description-text"
          className="whitespace-pre-line text-[15px] leading-relaxed text-text [overflow-wrap:anywhere]"
        >
          {text}
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="text-sm text-[color:var(--color-accent-800)]">
          {labels.error}
        </p>
      )}
    </section>
  );
}
