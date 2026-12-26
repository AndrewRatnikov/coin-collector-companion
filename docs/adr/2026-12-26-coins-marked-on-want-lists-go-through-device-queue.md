# Coins marked as owned on a want list, online or offline, go through a queue in `localStorage` that the open app sends, and a sent mark keeps hiding its coin on lists requested before the send

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** orchestrator run `run_20261226_165951` (growth 5.5: mark missing coins from the want lists, also with no connection; the task set the queue, its triggers and what the lists show, the Web Locks and request-time mechanisms are the Architect's)
- **Code:** `apps/web/src/lib/pending-owned.ts`, `apps/web/src/lib/pending-owned-send.ts`, `apps/web/src/lib/requested-at.ts`, `apps/web/src/lib/marked-lists.ts`, `apps/web/src/lib/hooks/use-mark-coins.ts`, `apps/web/src/lib/hooks/use-saved-list.ts`, `apps/web/src/components/pwa/pending-owned-runtime.tsx`
- **Supersedes:** `docs/prd_v2.md` 14b ("Offline is read-only", rewritten in this run)

## Context

A collector at a coin show, often with no signal, should be able to tick off a coin on `/want-list` or `/sets/[id]/missing`. The mark has to survive closing the app, must never remove a coin the user already owns, and must be deletable at once at sign-out. iPhone has no Background Sync. The saved copies of the lists ([2026-12-25-saved-want-lists-in-localstorage-per-account](2026-12-25-saved-want-lists-in-localstorage-per-account.md)) can be older than a mark that has since been sent.

## Decision

- **Storage.** One `localStorage` key per account and coin, `ccc-pending-owned:{accountId}:{coinId}`, holding `{ v, coinId, label, markedAt, heldBy, sentAt }`. Every tap uses it, also online. An entry only ever says "owned". A tap whose entry can't be written leaves the coin on the list with an error. Nothing in the module throws.
- **Undo.** While its undo toast is open a mark is held by its tab (`heldBy`) and is not sent. Undo deletes the entry and sends nothing. Leaving the page releases it.
- **Holds across tabs.** Each page holds the Web Lock `ccc-pending-owned-tab:{tabId}`, so another tab's held mark becomes sendable when that page is gone, also after a crash. Without Web Locks (plain http) a foreign hold lasts 60 seconds.
- **Sending.** `PATCH /collection { coinIds, owned: true }`, at most 1000 ids per request, only for the signed-in account, which is checked again when the answer arrives. One run at a time, across tabs through the lock `ccc-pending-owned-send`. Tried when a toast closes, on app load and each path change, on `online`, on becoming visible and every 30 seconds while visible; the automatic triggers are off on `/auth/*`.
- **Failures.** No response, a timeout, a 5xx, a 429 or any other 4xx except 404 keeps the marks. After a 404 for several coins they are sent one by one, starts at least 1 second apart. A coin that gets a 404 on its own is dropped and named in a notice that stays until dismissed.
- **What the lists show.** Waiting marks are applied on top of the live list or the saved copy, never written into the copy. A sent entry keeps `sentAt` (when the confirmation arrived) and hides its coin on any list whose request started at or before that time. The request time is kept beside the query data and as an optional `requestedAt` on saved copies (missing reads as 0). On a set list the hidden coins are added to the list's own `ownedCount`; `applyOwnershipToGaps` is not used, because a saved copy leaves owned slots out.
- **Cleanup.** On app load, a sent entry over 7 days old is removed unless a saved copy requested before the send still lists the coin as missing.

## Alternatives considered

- **The optimistic ownership hook with paused mutations** (the wording of backlog 5.5). It lives in memory, so marks are lost when the app closes.
- **One array per account.** Two tabs would overwrite each other.
- **IndexedDB.** Deletion at sign-out is asynchronous and can be cut off by the redirect.
- **The Background Sync API.** iPhone doesn't support it.
- **A lease with a heartbeat in `localStorage` for holds.** A suspended phone page stops its heartbeat, so another tab would send a mark whose Undo is still open.
- **Rewriting every saved copy after a send.** Copies would no longer hold only what the server returned, and the rewrite can fail halfway.
- **Comparing `sentAt` with a copy's `savedAt`.** That is the arrival time, so a request started before the send would bring the coin back.

## Consequences

- Marks reach the server only while the app is open with a connection. "Owned since" shows the day the mark was sent, not the day it was tapped.
- If the user removes the coin elsewhere while its mark waits, sending the mark owns it again.
- Only the want lists and `/offline` know about waiting marks; the collection, set and coin pages show the coin as owned only after the send.
- In a set with a minimum grade, a newly marked coin shows nowhere on the set list until a newer copy puts it under "Upgrade wanted".
- Without Web Locks two tabs may send the same coin. That is safe, because the API skips coins already owned.
- Sending one by one is slow by design (300 waiting coins take 5 minutes), and the lists refresh only when the run ends. Any 404 on a single coin drops it, also one not caused by a missing coin.
- A tab suspended in the middle of a request keeps the send lock until it wakes or is discarded; other tabs can't send meanwhile.
- The rule compares device times, so a clock set back after a send can keep hiding the coin on newer lists.
- `requestedAt` was added to saved copies without raising `SAVED_LIST_FORMAT`, so nobody lost a saved list. Saved copies must keep holding exactly what the server returned.
- A 429 on a list refresh now counts as a server failure in `requestFailure`, not a client error: marking quickly online can reach the API's rate limit, and the list should stay on screen.
- A list page stored by the service worker before this change has no mark mode until it is refreshed online.
- What happens to the marks when a session ends: [2026-12-26-only-a-deliberate-session-end-deletes-unsent-marks](2026-12-26-only-a-deliberate-session-end-deletes-unsent-marks.md).
