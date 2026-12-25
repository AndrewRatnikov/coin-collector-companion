# Signing out always succeeds on the device, and a server logout that could not be sent is sent later

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_144813` (growth 5.4; the task required sign-out to remove saved lists also offline)
- **Code:** `apps/web/src/lib/auth-api.ts`, `apps/web/src/lib/session.ts`, `apps/web/src/components/pwa/pwa-runtime.tsx`
- **Supersedes:** `docs/backlog_password-management.md` task 2.11 (await the server logout before clearing the token)

## Context

The saved lists must leave the device when the user signs out, with or without a connection. The refresh token is in an `httpOnly` cookie, so only the server can revoke it and clear it.

## Decision

- `logout()` waits for `POST /auth/logout` for at most 5 seconds. On any failure or timeout it sets the `ccc-logout-pending` flag in `localStorage`. It then always runs `endSession()` and never rejects.
- The pending logout is sent while signed out, on app load, on reconnect and on leaving an `/auth/*` page; never while on an `/auth/*` page, where it would race the Google callback's refresh. A success or a 4xx drops the flag.
- A new sign-in drops the flag without sending: the cookie now belongs to the new session.
- A completed password reset also ends the local session, because the API revokes every session.

## Alternatives considered

- **Block sign-out until the server answers.** Sign-out must work offline.
- **Forget the server session.** It would stay valid until it expires.

## Consequences

- Until the pending logout is sent, the server session and the cookie still exist, although the app shows the user as signed out.
- If the user signs in again first, or the flag can't be written, the old server session lasts until it expires.
