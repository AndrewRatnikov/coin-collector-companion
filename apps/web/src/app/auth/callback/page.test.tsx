/**
 * Tests for: AuthCallbackPage (/auth/callback)
 * Contract source: plan.md § Interface Contract → Page: /auth/callback
 * Covers criteria: #19, #22
 *
 * CONTRACT_GAP: none.
 *
 * refreshAccessToken, track and getFirstTouchChannel are mocked (no network, no PostHog);
 * next/navigation's useRouter is mocked. The query string is set with window.history.pushState.
 */

import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AuthCallbackPage from '@/app/auth/callback/page';
import { refreshAccessToken } from '@/lib/auth-api';
import { getFirstTouchChannel, track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
}));

const refreshMock = vi.mocked(refreshAccessToken);
const trackMock = vi.mocked(track);
const channelMock = vi.mocked(getFirstTouchChannel);

function visit(search: string) {
  window.history.pushState({}, '', `/auth/callback${search}`);
}

describe('AuthCallbackPage', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    refreshMock.mockReset();
    refreshMock.mockResolvedValue({ accessToken: 'tok-abc' });
    trackMock.mockClear();
    channelMock.mockReset();
    channelMock.mockReturnValue('direct');
    visit('');
  });

  it('renders the page root with a status message while signing in', () => {
    refreshMock.mockReturnValue(new Promise(() => {}));
    visit('?returnTo=%2Fsets');
    render(<AuthCallbackPage />);

    const root = screen.getByTestId('auth-callback-page');
    expect(root.tagName).toBe('MAIN');
    expect(screen.getByRole('status')).toHaveTextContent('Signing you in…');
  });

  describe('success', () => {
    it('refreshes once, then routes to the validated returnTo', async () => {
      visit('?returnTo=%2Fsets');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
      expect(refreshMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledTimes(1);
    });

    it('routes to a different returnTo with its query string intact', async () => {
      visit('?returnTo=%2Fsets%2Fabc%3Fview%3Dalbum');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets/abc?view=album'));
    });

    it('routes to /dashboard when returnTo is missing', async () => {
      visit('');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/dashboard'));
    });

    it.each(['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/\\evil.com'])(
      'routes to /dashboard instead of the unsafe returnTo %j',
      async (raw) => {
        visit(`?returnTo=${encodeURIComponent(raw)}`);
        render(<AuthCallbackPage />);

        await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/dashboard'));
        expect(replaceMock).not.toHaveBeenCalledWith(raw);
      },
    );

    it('does not route before the refresh has resolved', async () => {
      let resolve: (value: { accessToken: string }) => void = () => {};
      refreshMock.mockReturnValue(
        new Promise((r) => {
          resolve = r;
        }),
      );
      visit('?returnTo=%2Fsets');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
      expect(replaceMock).not.toHaveBeenCalled();

      resolve({ accessToken: 'tok-abc' });
      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
    });
  });

  describe('analytics (criterion 22)', () => {
    it('tracks user_signed_up with method google once when new=1 and the refresh succeeded', async () => {
      channelMock.mockReturnValue('reddit');
      visit('?returnTo=%2Fsets&new=1');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
      expect(trackMock).toHaveBeenCalledTimes(1);
      expect(trackMock).toHaveBeenCalledWith('user_signed_up', { channel: 'reddit', method: 'google' });
    });

    it('sends whatever channel it is given', async () => {
      channelMock.mockReturnValue('direct');
      visit('?returnTo=%2Fsets&new=1');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(trackMock).toHaveBeenCalledTimes(1));
      expect(trackMock).toHaveBeenCalledWith('user_signed_up', { channel: 'direct', method: 'google' });
    });

    it('tracks nothing without new=1', async () => {
      visit('?returnTo=%2Fsets');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
      expect(trackMock).not.toHaveBeenCalled();
    });

    it.each(['0', 'true', ''])('tracks nothing for new=%j', async (value) => {
      visit(`?returnTo=%2Fsets&new=${value}`);
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
      expect(trackMock).not.toHaveBeenCalled();
    });

    it('never puts the returnTo or anything personal in the event', async () => {
      visit('?returnTo=%2Fsets%2Fprivate-set&new=1');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(trackMock).toHaveBeenCalledTimes(1));
      expect(JSON.stringify(trackMock.mock.calls)).not.toContain('private-set');
      expect(JSON.stringify(trackMock.mock.calls)).not.toContain('tok-abc');
    });
  });

  describe('failure', () => {
    it('goes to /login?error=failed when the refresh rejects, and tracks nothing', async () => {
      refreshMock.mockRejectedValue(new ApiError(401, 'Invalid or expired refresh token'));
      visit('?returnTo=%2Fsets&new=1');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login?error=failed'));
      expect(replaceMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).not.toHaveBeenCalledWith('/sets');
      expect(trackMock).not.toHaveBeenCalled();
    });

    it('goes to /login?error=failed when there is no refresh cookie at all (no returnTo)', async () => {
      refreshMock.mockRejectedValue(new Error('network down'));
      visit('');
      render(<AuthCallbackPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login?error=failed'));
      expect(replaceMock).not.toHaveBeenCalledWith('/dashboard');
    });
  });

  describe('React StrictMode double effect', () => {
    it('calls refreshAccessToken exactly once and routes once', async () => {
      visit('?returnTo=%2Fsets&new=1');
      render(
        <StrictMode>
          <AuthCallbackPage />
        </StrictMode>,
      );

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/sets'));
      expect(refreshMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledTimes(1);
      expect(trackMock).toHaveBeenCalledTimes(1);
    });
  });
});
