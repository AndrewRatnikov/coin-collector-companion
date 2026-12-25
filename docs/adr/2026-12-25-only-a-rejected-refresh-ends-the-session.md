# Only a refresh the server rejects, or a 401 that survives a successful refresh, ends a session, and one refresh runs at a time

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_144813` (growth 5.4; the task asked to fix this first, the single refresh is the Architect's)
- **Code:** `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/session.ts`, `apps/web/src/components/providers/query-provider.tsx`
- **Supersedes:** `docs/backlog_password-management.md` task 2.10 (clear and redirect whenever the refresh attempt fails)

## Context

A lost connection during a silent refresh looked the same as a rejected session, so a signal drop signed the user out. With offline want lists, ending a session also deletes the saved lists. The API rotates the refresh token and treats a reused one as theft, revoking the whole family, so the parallel requests of a want-list page with an expired access token could revoke the session.

## Decision

- `POST /auth/refresh` answering 401 or 403 is a rejection. No response, a timeout, any other status or a 200 without an `accessToken` throws, and the session and token are kept.
- After a successful refresh, only a 401 on the retried request ends the session. Any other error from the retry is thrown as its own `ApiError`.
- One refresh runs at a time. Requests with the same expired token share it; one with a different expired token waits and then runs its own, so it can't end a session the server never rejected.
- A request that gets a 401 after a parallel one already refreshed retries with the stored token first. A request that gets a 401 after a sign-out or an account change does not refresh. A late refresh answer is stored only if the stored token is still the one that prompted it.
- A session ends on the device only through `endSession()`: it clears the token and the account's saved lists, calls the `onSessionEnd` listeners (`QueryProvider` clears the query cache) and then removes unneeded page shells. Everything before the last step is synchronous.

## Alternatives considered

- **Let parallel requests each refresh.** A reused rotated token revokes the session, which would now also delete the saved lists.
- **Always refresh first, and throw the 401 if the stored token changed** (the plan). It would show an error on a page whose session is fine and rotate the token again for nothing.

## Consequences

- An expired access token no longer blocks reading saved lists offline.
- New code that ends a session must call `endSession()`, not `clearStoredToken()`.
- Clearing the query cache on session end also closes the gap noted in [2026-10-19-catalog-badges-from-two-batched-queries](2026-10-19-catalog-badges-from-two-batched-queries.md), where a previous account's cached data could show briefly after an account switch.
- "One at a time" holds within one tab; two tabs can still refresh at once.
- If the server rotates the token and the answer is lost, the next refresh is rejected as reuse and signs the user out. Changing that needs an API change, which was out of scope.
