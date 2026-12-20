import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CoinAiDescription } from '@/components/catalog/coin-ai-description';
import { refreshAccessToken } from '@/lib/auth-api';
import { setStoredToken } from '@/lib/auth-token';

vi.mock('@/lib/auth-api', () => ({ refreshAccessToken: vi.fn() }));

const labels = { button: 'Describe', loading: 'Thinking', stop: 'Stop', error: 'Failed' };
const fetchMock = vi.fn<typeof fetch>();

/** A 200 whose body the test feeds by hand; aborting the request errors it, as a real fetch does. */
function respondWithStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  fetchMock.mockImplementationOnce(async (_url, init) => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
        init?.signal?.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError')));
      },
    });
    return new Response(body);
  });
  return {
    send: (bytes: Uint8Array) => act(async () => controller.enqueue(bytes)),
    end: () => act(async () => controller.close()),
  };
}

const bytes = (text: string) => new TextEncoder().encode(text);
const renderIt = () =>
  render(
    <StrictMode>
      <CoinAiDescription coinId="coin-1" labels={labels} />
    </StrictMode>,
  );
const start = () => userEvent.click(screen.getByRole('button', { name: 'Describe' }));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_AI_FEATURES', '1');
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test/api/v1');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  vi.mocked(refreshAccessToken).mockReset();
  localStorage.clear();
  setStoredToken('token-1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CoinAiDescription', () => {
  it.each(['', '0', 'true'])('renders nothing when the flag is %j', (value) => {
    vi.stubEnv('NEXT_PUBLIC_AI_FEATURES', value);
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the text in pieces as it arrives', async () => {
    const stream = respondWithStream();
    renderIt();
    await start();

    expect(screen.getByRole('status')).toHaveTextContent('Thinking');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/api/v1/ai/coins/coin-1/description');
    expect(init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer token-1' } });

    await stream.send(bytes('A famous '));
    expect(await screen.findByText('A famous')).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await stream.send(bytes('cent.'));
    expect(await screen.findByText('A famous cent.')).toBeVisible();

    await stream.end();
    expect(await screen.findByRole('button', { name: 'Describe' })).toBeVisible();
  });

  it('keeps a character that is split between two chunks', async () => {
    const stream = respondWithStream();
    renderIt();
    await start();
    const all = bytes('25 ¢ coin');
    await stream.send(all.slice(0, 4));
    await stream.send(all.slice(4));
    await stream.end();
    expect(await screen.findByText('25 ¢ coin')).toBeVisible();
  });

  it('Stop cancels the request and keeps the text so far, without an error', async () => {
    const stream = respondWithStream();
    renderIt();
    await start();
    await stream.send(bytes('A famous'));
    await screen.findByText('A famous');

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('button', { name: 'Describe' })).toBeVisible();
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    expect(screen.getByText('A famous')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('cancels the request when it unmounts', async () => {
    respondWithStream();
    const { unmount } = renderIt();
    await start();
    unmount();
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it('refreshes an expired access token once and retries', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
    fetchMock.mockResolvedValueOnce(new Response('A cent.'));
    vi.mocked(refreshAccessToken).mockImplementation(async () => {
      setStoredToken('token-2');
      return { accessToken: 'token-2' };
    });
    renderIt();
    await start();

    expect(await screen.findByText('A cent.')).toBeVisible();
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ headers: { Authorization: 'Bearer token-2' } });
  });

  it.each([
    ['an HTTP error', () => new Response(null, { status: 429 })],
    ['an empty stream', () => new Response('')],
  ])('shows the error and allows another try after %s', async (_name, response) => {
    fetchMock.mockResolvedValueOnce(response());
    renderIt();
    await start();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Failed'));
    expect(screen.getByRole('button', { name: 'Describe' })).toBeEnabled();
  });
});
