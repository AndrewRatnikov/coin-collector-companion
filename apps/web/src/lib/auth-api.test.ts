/**
 * Tests for: auth-api
 * Contract source: runs/run_20260721_094026/plan.md § Interface Contract → Module: auth-api
 *                   runs/run_20260802_172836/plan.md § Interface Contract → Module: auth-api (MODIFY)
 *                   runs/run_20260802_183303/plan.md § Interface Contract → Module: auth-api (MODIFY)
 *                   runs/run_20260802_221803/plan.md § Interface Contract → Module: apps/web/src/lib/auth-api.ts (MODIFY)
 *                   runs/run_20261001_214421/plan.md § Interface Contract → Web API: deleteAccount (MODIFY)
 *                   runs/run_20261202_211025/plan.md § Interface Contract → API client: auth-api.ts (MODIFY)
 * Covers criteria: #2 (from run_20260721_094026's prd.md), #4 (from run_20260802_172836's prd.md),
 *                  #5 (from run_20260802_183303's prd.md), #11 (from run_20260802_221803's prd.md),
 *                  #13 (from run_20261001_214421's prd.md),
 *                  #16, #21 (from run_20261202_211025's prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * run_20260802_183303: adds changePassword() coverage (new describe block below), including a
 * regression assertion that a wrong-current-password 401 rejection does NOT clear the stored
 * token (proving auth-api.ts's changePassword() actually passes the { skipAuthRedirectOn401:
 * true } option through to apiFetch, per plan.md). Every existing describe block above is
 * carried over byte-identical.
 *
 * run_20260802_221803: adds refreshAccessToken()/logout() coverage (new describe blocks
 * below). Every existing describe block above is carried over byte-identical.
 *
 * run_20261001_214421: adds deleteAccount() coverage (new describe block at the end).
 *
 * run_20261202_211025: the getCurrentUser fixtures gain hasPassword/providers (CurrentUser now
 * requires them); new describe blocks cover setPassword() and deleteAccountWithEmail().
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// fetch is mocked via vi.stubGlobal, not vi.mock(), see vitest.setup.ts
import {
  login,
  register,
  getCurrentUser,
  changePassword,
  setPassword,
  refreshAccessToken,
  logout,
  deleteAccount,
  deleteAccountWithEmail,
} from '@/lib/auth-api';
import { getStoredToken, setStoredToken } from '@/lib/auth-token';

function stubFetchResolving(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('auth-api', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('criterion 2: login/register store the returned accessToken on success', () => {
    it('login stores accessToken on success and returns the response', async () => {
      stubFetchResolving(200, { accessToken: 'tok-123' });
      const result = await login({ email: 'a@example.com', password: 'password123' });
      expect(result).toEqual({ accessToken: 'tok-123' });
      expect(getStoredToken()).toBe('tok-123');
    });

    it('login posts to /auth/login with the credentials as the JSON body', async () => {
      const fetchMock = stubFetchResolving(200, { accessToken: 'tok-123' });
      await login({ email: 'a@example.com', password: 'password123' });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/login');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({ email: 'a@example.com', password: 'password123' });
    });

    it('register stores accessToken on success and returns the response', async () => {
      stubFetchResolving(200, { accessToken: 'tok-456' });
      const result = await register({ email: 'b@example.com', password: 'password123' });
      expect(result).toEqual({ accessToken: 'tok-456' });
      expect(getStoredToken()).toBe('tok-456');
    });

    it('register posts to /auth/register with the credentials as the JSON body', async () => {
      const fetchMock = stubFetchResolving(200, { accessToken: 'tok-456' });
      await register({ email: 'b@example.com', password: 'password123' });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/register');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({ email: 'b@example.com', password: 'password123' });
    });

    it('login does not store a token when the request fails (wrong credentials)', async () => {
      stubFetchResolving(401, { message: 'Invalid credentials' });
      await expect(login({ email: 'a@example.com', password: 'wrong' })).rejects.toThrow();
      expect(getStoredToken()).toBeNull();
    });

    it('register propagates a rejection without storing a token (e.g. duplicate email)', async () => {
      stubFetchResolving(409, { message: 'Email already registered' });
      await expect(register({ email: 'dup@example.com', password: 'password123' })).rejects.toThrow();
      expect(getStoredToken()).toBeNull();
    });
  });

  describe('criterion 4 (run_20260802_172836): getCurrentUser fetches GET /auth/me', () => {
    it('resolves with the CurrentUser shape returned by GET /auth/me', async () => {
      const currentUser = {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        email: 'collector@example.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        hasPassword: true,
        providers: [],
      };
      stubFetchResolving(200, currentUser);

      const result = await getCurrentUser();

      expect(result).toEqual(currentUser);
    });

    it('passes through hasPassword and providers for a Google-only account (run_20261202_211025)', async () => {
      const googleUser = {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        email: 'collector@example.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        hasPassword: false,
        providers: ['google'],
      };
      stubFetchResolving(200, googleUser);

      const result = await getCurrentUser();

      expect(result.hasPassword).toBe(false);
      expect(result.providers).toEqual(['google']);
    });

    it('makes a GET request to /auth/me with no body', async () => {
      const fetchMock = stubFetchResolving(200, {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        email: 'collector@example.com',
        createdAt: '2026-01-01T00:00:00.000Z',
        hasPassword: true,
        providers: [],
      });

      await getCurrentUser();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/me');
      expect(init.method === undefined || init.method === 'GET').toBe(true);
      expect(init.body).toBeUndefined();
    });

    it('propagates a rejection when the request fails (e.g. unauthenticated)', async () => {
      stubFetchResolving(401, { message: 'Unauthorized' });
      await expect(getCurrentUser()).rejects.toThrow();
    });
  });

  describe('criterion 5 (run_20260802_183303): changePassword sends PATCH /auth/password', () => {
    it('sends a PATCH request with currentPassword/newPassword as the JSON body', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await changePassword('oldpassword123', 'newpassword123');

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/password');
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword123',
      });
    });

    it('resolves to undefined on a 204 success response', async () => {
      stubFetchResolving(204, undefined);

      await expect(changePassword('oldpassword123', 'newpassword123')).resolves.toBeUndefined();
    });

    it('propagates a rejection on a wrong-current-password 401', async () => {
      stubFetchResolving(401, { message: 'Current password is incorrect' });

      await expect(changePassword('wrongpassword', 'newpassword123')).rejects.toThrow();
    });

    it('does not clear the stored token on a wrong-current-password 401 (skipAuthRedirectOn401)', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(401, { message: 'Current password is incorrect' });

      await expect(changePassword('wrongpassword', 'newpassword123')).rejects.toThrow();

      expect(getStoredToken()).toBe('tok-abc');
    });
  });

  describe('criterion 21 (run_20261202_211025): setPassword sends PATCH /auth/password with only newPassword', () => {
    it('sends a PATCH with { newPassword } and no currentPassword key', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await setPassword('first-password-123');

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/password');
      expect(init.method).toBe('PATCH');
      const body = JSON.parse(init.body as string);
      expect(body).toEqual({ newPassword: 'first-password-123' });
      expect(body).not.toHaveProperty('currentPassword');
    });

    it('sends whatever password it is given (a second distinct input)', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await setPassword('another-password-456');

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ newPassword: 'another-password-456' });
    });

    it('resolves to undefined on 204 and keeps the stored token on a 401 (skipAuthRedirectOn401)', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(204, undefined);
      await expect(setPassword('first-password-123')).resolves.toBeUndefined();

      stubFetchResolving(401, { message: 'Unauthorized' });
      await expect(setPassword('first-password-123')).rejects.toMatchObject({ status: 401 });
      expect(getStoredToken()).toBe('tok-abc');
    });
  });

  describe('criterion 11 (run_20260802_221803): refreshAccessToken sends POST /auth/refresh', () => {
    it('posts to /auth/refresh with no body', async () => {
      const fetchMock = stubFetchResolving(200, { accessToken: 'new-tok' });

      await refreshAccessToken();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/refresh');
      expect(init.method).toBe('POST');
    });

    it('stores the returned accessToken on success and returns the response', async () => {
      stubFetchResolving(200, { accessToken: 'new-tok' });

      const result = await refreshAccessToken();

      expect(result).toEqual({ accessToken: 'new-tok' });
      expect(getStoredToken()).toBe('new-tok');
    });

    it('propagates a rejection without storing a token when the refresh cookie is invalid', async () => {
      stubFetchResolving(401, { message: 'Invalid or expired refresh token' });

      await expect(refreshAccessToken()).rejects.toThrow();
      expect(getStoredToken()).toBeNull();
    });

    it('does not clear an existing stored token on a failed refresh (skipAuthRedirectOn401)', async () => {
      setStoredToken('still-here');
      stubFetchResolving(401, { message: 'Invalid or expired refresh token' });

      await expect(refreshAccessToken()).rejects.toThrow();

      expect(getStoredToken()).toBe('still-here');
    });
  });

  describe('criterion 11 (run_20260802_221803): logout sends POST /auth/logout then clears the stored token', () => {
    it('posts to /auth/logout with no body', async () => {
      setStoredToken('tok-abc');
      const fetchMock = stubFetchResolving(204, undefined);

      await logout();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/logout');
      expect(init.method).toBe('POST');
    });

    it('clears the stored token after the server call resolves', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(204, undefined);

      await logout();

      expect(getStoredToken()).toBeNull();
    });

    it('propagates a rejection and does NOT clear the token when the server call fails (awaited, not fire-and-forget)', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(500, { message: 'Internal error' });

      await expect(logout()).rejects.toThrow();

      expect(getStoredToken()).toBe('tok-abc');
    });
  });

  describe('criterion 13 (run_20261001_214421): deleteAccount sends DELETE /auth/account', () => {
    it('sends a DELETE request with the password as the JSON body', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await deleteAccount('hunter2-hunter2');

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/account');
      expect(init.method).toBe('DELETE');
      expect(JSON.parse(init.body as string)).toEqual({ password: 'hunter2-hunter2' });
    });

    it('sends whatever password it is given (a second distinct input)', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await deleteAccount('another-password');

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ password: 'another-password' });
    });

    it('resolves to undefined on a 204 response and does not clear the stored token itself', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(204, undefined);

      await expect(deleteAccount('hunter2-hunter2')).resolves.toBeUndefined();

      expect(getStoredToken()).toBe('tok-abc');
    });

    it('rejects on a wrong-password 401 and keeps the stored token (skipAuthRedirectOn401)', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(401, { message: 'Password is incorrect' });

      await expect(deleteAccount('wrong-password')).rejects.toMatchObject({ status: 401 });

      expect(getStoredToken()).toBe('tok-abc');
    });
  });

  describe('criterion 21 (run_20261202_211025): deleteAccountWithEmail sends DELETE /auth/account with confirmEmail', () => {
    it('sends a DELETE with { confirmEmail } and no password key', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await deleteAccountWithEmail('collector@example.com');

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/auth/account');
      expect(init.method).toBe('DELETE');
      const body = JSON.parse(init.body as string);
      expect(body).toEqual({ confirmEmail: 'collector@example.com' });
      expect(body).not.toHaveProperty('password');
    });

    it('sends whatever email it is given (a second distinct input)', async () => {
      const fetchMock = stubFetchResolving(204, undefined);

      await deleteAccountWithEmail('other@example.org');

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ confirmEmail: 'other@example.org' });
    });

    it('rejects on a 401 and keeps the stored token (skipAuthRedirectOn401)', async () => {
      setStoredToken('tok-abc');
      stubFetchResolving(401, { message: 'Email does not match' });

      await expect(deleteAccountWithEmail('wrong@example.com')).rejects.toMatchObject({ status: 401 });

      expect(getStoredToken()).toBe('tok-abc');
    });
  });
});
