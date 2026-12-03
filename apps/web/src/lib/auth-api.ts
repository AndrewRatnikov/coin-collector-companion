import type { AccountSignInMethods, Role } from '@coin-collector/shared';
import { apiFetch } from './api-client';
import { clearStoredToken, setStoredToken } from './auth-token';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
}

// hasPassword and providers (from AccountSignInMethods) say how the account can sign in:
// Settings shows "Set a password" and the email-confirmed delete when hasPassword is false.
export interface CurrentUser extends AccountSignInMethods {
  id: string;
  email: string;
  createdAt: string;
  // Only drives what the UI shows (e.g. the Admin nav link). The API re-checks the role
  // from the database on every admin request.
  role: Role;
}

export async function login(credentials: LoginCredentials): Promise<AuthResponse> {
  const response = await apiFetch<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  setStoredToken(response.accessToken);
  return response;
}

export async function register(credentials: RegisterCredentials): Promise<AuthResponse> {
  // POST /auth/register only creates the account (returns { id, email, createdAt }, no
  // token) — login and register are separate endpoints by backend design. Chain into
  // login() with the same credentials so signing up actually authenticates the user.
  await apiFetch<{ id: string; email: string; createdAt: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  return login(credentials);
}

export async function getCurrentUser(): Promise<CurrentUser> {
  return apiFetch<CurrentUser>('/auth/me');
}

// PATCH /auth/password (backlog_password-management.md Step 1, task 1.3). Opts out of
// apiFetch's default 401-clears-session behavior — a wrong current password is a normal,
// still-authenticated rejection, not a signal that the session itself is invalid.
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return apiFetch<void>(
    '/auth/password',
    { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) },
    { skipAuthRedirectOn401: true },
  );
}

// PATCH /auth/password without a current password: an account created through Google (no
// password yet) sets its first one. Same 401 handling as changePassword.
export async function setPassword(newPassword: string): Promise<void> {
  return apiFetch<void>(
    '/auth/password',
    { method: 'PATCH', body: JSON.stringify({ newPassword }) },
    { skipAuthRedirectOn401: true },
  );
}

// DELETE /auth/account. Opts out of apiFetch's 401-clears-session behavior: a wrong password
// is a normal, still-authenticated rejection. It does not clear the stored token on success;
// the caller does that along with the rest of the local cleanup.
export async function deleteAccount(password: string): Promise<void> {
  return apiFetch<void>(
    '/auth/account',
    { method: 'DELETE', body: JSON.stringify({ password }) },
    { skipAuthRedirectOn401: true },
  );
}

// DELETE /auth/account for an account without a password: confirmed by typing the account's
// email instead. Same 401 handling and no local cleanup, as deleteAccount.
export async function deleteAccountWithEmail(confirmEmail: string): Promise<void> {
  return apiFetch<void>(
    '/auth/account',
    { method: 'DELETE', body: JSON.stringify({ confirmEmail }) },
    { skipAuthRedirectOn401: true },
  );
}

// POST /auth/refresh (backlog_password-management.md Step 2, task 2.11). A pure
// request/response call with no redirect side effect of its own (skipAuthRedirectOn401) —
// the redirect-on-failure behavior lives entirely in apiFetch's own internal silent-refresh
// path, not here.
export async function refreshAccessToken(): Promise<AuthResponse> {
  const response = await apiFetch<AuthResponse>(
    '/auth/refresh',
    { method: 'POST' },
    { skipAuthRedirectOn401: true },
  );
  setStoredToken(response.accessToken);
  return response;
}

// POST /auth/logout (backlog_password-management.md Step 2, task 2.11). Awaited, not
// fire-and-forget, so the server-side revocation actually completes before local state
// clears.
export async function logout(): Promise<void> {
  await apiFetch<void>('/auth/logout', { method: 'POST' }, { skipAuthRedirectOn401: true });
  clearStoredToken();
}

export interface ForgotPasswordResponse {
  message: string;
}

// POST /auth/forgot-password (backlog_password-management.md Step 3, task 3.6). The API
// answers with the same generic message whether or not the email is registered.
export async function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return apiFetch<ForgotPasswordResponse>(
    '/auth/forgot-password',
    { method: 'POST', body: JSON.stringify({ email }) },
    { skipAuthRedirectOn401: true },
  );
}

// POST /auth/reset-password (task 3.6). The API logs out every session for the account on
// success, so any access token stored in this browser is cleared too.
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiFetch<void>(
    '/auth/reset-password',
    { method: 'POST', body: JSON.stringify({ token, newPassword }) },
    { skipAuthRedirectOn401: true },
  );
  clearStoredToken();
}
