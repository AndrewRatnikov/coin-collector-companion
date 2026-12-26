import { getStoredToken, setStoredToken } from './auth-token';
import { currentAccountId } from './quick-add-recent-sets';
import { endSession } from './session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;
const REQUEST_TIMEOUT_MS = 75_000; // Render cold start is ~30-60s (SD §6)
const REFRESH_PATH = '/auth/refresh';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    // Nest's ValidationPipe sends `message` as an array of per-field strings (e.g.
    // "email must be an email"); `message` above is the joined display string, `details`
    // keeps the raw entries so callers can map them back to individual form fields.
    public readonly details: string[] = [message],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ApiFetchOptions {
  // Set when a 401 from this specific call means something other than "the session itself
  // is invalid" (e.g. PATCH /auth/password's "wrong current password" response, which is
  // still a fully authenticated request) — skips the default clear-token-and-redirect
  // behavior below so the caller can show an inline error instead of losing the session.
  skipAuthRedirectOn401?: boolean;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    // credentials: 'include' on every call so the browser sends/receives the httpOnly
    // refresh-token cookie (backlog_password-management.md Step 2) — web and API are on
    // different origins, so this is required for the cookie to travel at all.
    return await fetch(url, { ...init, signal: controller.signal, credentials: 'include' });
  } finally {
    clearTimeout(timer);
  }
}

// A timed-out or connection-refused fetch (AbortError / TypeError) means the request
// never reached the API — the signature of Render waking up from idle, not an app-level
// failure. Retrying those once is safe; HTTP error responses are never retried here since
// the server already processed the request (SD §6 — one retry, no keep-warm).
function isColdStartFailure(error: unknown): boolean {
  return (error instanceof DOMException && error.name === 'AbortError') || error instanceof TypeError;
}

// One-shot silent refresh: POST /auth/refresh directly via fetchWithTimeout (not through
// auth-api.ts's refreshAccessToken(), to avoid a circular import between the two modules).
// Returns the new access token, or null only when the server rejects the session (401/403).
// Anything else (no connection, a timeout, a 5xx) says nothing about the session, so it throws.
async function attemptSilentRefresh(staleToken: string): Promise<string | null> {
  const response = await fetchWithTimeout(`${API_BASE_URL}${REFRESH_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (response.status === 401 || response.status === 403) {
    return null;
  }
  const body = response.ok
    ? ((await response.json().catch(() => null)) as { accessToken?: unknown } | null)
    : null;
  const accessToken = body?.accessToken;
  if (typeof accessToken !== 'string' || accessToken === '') {
    throw new ApiError(response.status >= 500 ? response.status : 503, 'Could not refresh the session');
  }
  // A late answer must not replace the token of a newer sign-in, or undo a sign-out.
  if (getStoredToken() === staleToken) {
    setStoredToken(accessToken);
  }
  return accessToken;
}

let refreshInFlight: { staleToken: string; result: Promise<string | null> } | null = null;

// One refresh at a time: the API rotates the refresh token and treats a reused one as theft, so
// parallel refreshes could revoke the session. Calls with the same expired token share one.
async function refreshOnce(staleToken: string): Promise<string | null> {
  while (refreshInFlight && refreshInFlight.staleToken !== staleToken) {
    await refreshInFlight.result.catch(() => null);
  }
  if (!refreshInFlight) {
    const flight = { staleToken, result: attemptSilentRefresh(staleToken) };
    const clear = () => {
      if (refreshInFlight === flight) refreshInFlight = null;
    };
    refreshInFlight = flight;
    flight.result.then(clear, clear);
  }
  return refreshInFlight.result;
}

// After a 401: repeats the request once with a valid token, if there is or can be one. Returns
// the last answer and the token it was for.
async function retryAfter401(
  first: { response: Response; token: string },
  accountId: string | null,
  send: (token: string) => Promise<Response>,
): Promise<{ response: Response; token: string }> {
  let last = first;
  const stored = getStoredToken();
  if (stored !== first.token) {
    // Signed out, or another account signed in, while this request was running.
    if (!stored || accountId === null || currentAccountId() !== accountId) return first;
    // A parallel request has already refreshed the token: use that one.
    last = { response: await send(stored), token: stored };
    if (last.response.status !== 401) return last;
  }
  const refreshed = await refreshOnce(last.token);
  if (refreshed === null || getStoredToken() !== refreshed) return last;
  return { response: await send(refreshed), token: refreshed };
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, options: ApiFetchOptions = {}): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('NEXT_PUBLIC_API_URL is not set');
  }

  // A FormData body (multipart upload) must not get a Content-Type from us: the browser sets
  // `multipart/form-data` with the boundary itself.
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;

  const headers = new Headers(init.headers);
  if (!isFormData) {
    headers.set('Content-Type', 'application/json');
  }

  const token = getStoredToken();
  const accountId = token ? currentAccountId() : null;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const url = `${API_BASE_URL}${path}`;
  const requestInit: RequestInit = { ...init, headers };

  let response: Response;
  try {
    response = await fetchWithTimeout(url, requestInit);
  } catch (error) {
    if (!isColdStartFailure(error)) throw error;
    response = await fetchWithTimeout(url, requestInit);
  }

  if (!response.ok) {
    // A 401 on a request that actually carried a token means the access token was rejected
    // (expired/invalid JWT). A 401 with no token attached (e.g. /auth/login's own
    // wrong-password response) is a normal anonymous-request failure, not a session
    // invalidation, so it's left for the caller (the login/signup form) to handle inline.
    // `skipAuthRedirectOn401` opts a specific authenticated call out of this entirely, for
    // the same reason — its 401 doesn't mean the session is invalid either (see
    // ApiFetchOptions above).
    if (token && response.status === 401 && !options.skipAuthRedirectOn401) {
      let last = { response, token };
      // Try one silent refresh-and-retry first (backlog_password-management.md Step 2, task
      // 2.10) — never for /auth/refresh's own 401, which is what stops any recursive refresh
      // loop. It throws when the refresh got no usable answer: the session is then kept.
      if (path !== REFRESH_PATH) {
        last = await retryAfter401(last, accountId, (retryToken) => {
          const retryHeaders = new Headers(headers);
          retryHeaders.set('Authorization', `Bearer ${retryToken}`);
          return fetchWithTimeout(url, { ...init, headers: retryHeaders });
        });
        response = last.response;
        if (response.ok) {
          if (response.status === 204) {
            return undefined as T;
          }
          return (await response.json()) as T;
        }
      }

      // Still a 401: the server rejected the session, so it ends here — unless the stored token
      // is no longer the one that was rejected (a newer sign-in).
      if (response.status === 401 && getStoredToken() === last.token) {
        await endSession('server');
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
      }
    }

    const body: unknown = await response.json().catch(() => null);
    const message =
      body && typeof body === 'object' && 'message' in body
        ? (body as { message: unknown }).message
        : response.statusText;
    const details = Array.isArray(message) ? message.map(String) : [String(message)];
    throw new ApiError(response.status, details.join(', '), details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
