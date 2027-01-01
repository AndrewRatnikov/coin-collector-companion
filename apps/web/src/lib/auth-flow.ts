import { DEFAULT_RETURN_TO, sanitizeReturnTo } from '@coin-collector/shared';

/** The shortest password the API accepts (RegisterDto's @MinLength(8)). */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * The safe in-app path in a `?returnTo=` query string (e.g. `window.location.search`), or
 * DEFAULT_RETURN_TO when it is absent or rejected by sanitizeReturnTo.
 */
export function readReturnTo(search: string): string {
  return sanitizeReturnTo(new URLSearchParams(search).get('returnTo') ?? undefined);
}

function withReturnTo(base: '/signup' | '/login', returnTo: string | undefined): string {
  const safe = sanitizeReturnTo(returnTo);
  return safe === DEFAULT_RETURN_TO ? base : `${base}?returnTo=${encodeURIComponent(safe)}`;
}

/** `/signup`, carrying a checked `returnTo` unless it is the default landing page. */
export function signupHref(returnTo?: string): string {
  return withReturnTo('/signup', returnTo);
}

/** `/login`, carrying a checked `returnTo` unless it is the default landing page. */
export function loginHref(returnTo?: string): string {
  return withReturnTo('/login', returnTo);
}

/** The step that names and creates a copy of a checklist or of a collector's set. */
export function startSetPath(source: 'canonical' | 'user', id: string): string {
  return `/sets/new?cloneFrom=${source}&cloneFromId=${id}`;
}
