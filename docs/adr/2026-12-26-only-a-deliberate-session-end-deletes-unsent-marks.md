# Whoever ends a session says whether it was deliberate: only sign-out and account deletion delete the coins marked on the device, and sign-out asks before losing unsent ones

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** orchestrator run `run_20261226_165951` (growth 5.5; the task required the three session ends to be told apart)
- **Code:** `apps/web/src/lib/session.ts`, `apps/web/src/lib/auth-api.ts`, `apps/web/src/lib/api-client.ts`, `apps/web/src/components/settings/delete-account-section.tsx`, `apps/web/src/components/layout/site-nav.tsx`, `apps/web/src/components/layout/sign-out-prompt.tsx`

## Context

Coins marked on the want lists wait on the device until they can be sent ([2026-12-26-coins-marked-on-want-lists-go-through-device-queue](2026-12-26-coins-marked-on-want-lists-go-through-device-queue.md)). `endSession()` did not say why a session ended. Deleting the marks every time would let a rejected refresh lose a day's work; keeping them every time would leave them on a shared device after sign-out.

## Decision

- `endSession(reason)` takes a required `'deliberate' | 'server'`. Both still clear the token and the saved lists; only `'deliberate'` also deletes the account's marks and dropped-coin notices.
- `'deliberate'`: `logout()` and account deletion. `'server'`: a session the server rejected (`apiFetch`) and a completed password reset.
- Marks are stored per account, so kept ones are shown and sent only after the same account signs in again.
- Signing out with marks waiting first closes open undo toasts and tries to send for at most 5 seconds, behind a "Logging out…" overlay. If marks remain, or a coin was dropped during that send, a dialog asks before signing out. With nothing waiting, sign-out is as before.
- If the server ends the session during that send or during `logout()`, the marks are kept, because the user was not asked.

## Alternatives considered

- **Always delete the marks when a session ends.** A rejected refresh would lose unsent marks.
- **Always keep them.** They would stay on a shared device after sign-out.

## Consequences

- New code that ends a session must choose a reason.
- Sign-out still works offline ([2026-12-25-sign-out-works-offline-server-logout-sent-later](2026-12-25-sign-out-works-offline-server-logout-sent-later.md)), but with marks waiting it takes a confirmation, and confirming loses them.
- After the server ends a session ([2026-12-25-only-a-rejected-refresh-ends-the-session](2026-12-25-only-a-rejected-refresh-ends-the-session.md)), the coin ids and labels stay on the device under that account until it signs in there again and signs out. The privacy page says so.
- Deleting the account does not try to send or ask first.
