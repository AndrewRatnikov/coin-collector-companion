# The last import source is remembered in the browser, per account id, and cleared by Log out

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_123215` (the new "Import your collection" flow; the user's answer: remember it in the browser, per user id)
- **Code:** `apps/web/src/lib/import-source.ts`, `apps/web/src/app/collection/import/page.tsx`, `apps/web/src/components/layout/site-nav.tsx`

## Context

Someone who imports again should find their source already selected. Keeping it on the server would need a migration, which this run was not allowed without stopping, and one browser can be used by more than one account.

## Decision

- One `localStorage` key, `ccc-import-source`, holds `{ [accountId]: source }`, the same per-account shape as Quick add's recent sets.
- The page reads it on load and saves it only after a successful confirm, using the source sent with that preview.
- Reading never throws: with no account, no entry, an unreadable or unknown value, or blocked storage, the source is `spreadsheet`.
- An explicit Log out removes that account's entry. A forced sign-out leaves it, because it holds nothing private.

## Alternatives considered

- **A preference stored on the server.** Needs a migration; declined.
- **A single value under the key.** Two accounts on one browser would share it.

## Consequences

- No API or schema change. The choice does not follow the user to another browser or device.
- Deleting the account in Settings clears Quick add's recent sets but not this entry, so the account id and source name stay in that browser.
