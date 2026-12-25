# A hand-written service worker stores only want-list page shells, and a page it has no shell for falls back to `/offline`

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_144813` (installable web app with offline want lists, growth 5.4; the task required a hand-written worker with no new dependency and no API responses)
- **Code:** `apps/web/public/sw.js`, `apps/web/src/lib/pwa/service-worker.ts`, `apps/web/src/components/pwa/pwa-runtime.tsx`, `apps/web/src/app/offline/page.tsx`, `apps/web/next.config.ts`

## Context

A collector at a coin show with no signal should be able to tap the home-screen icon and read the want lists opened earlier. In-app links don't request the HTML document, so opening a list leaves nothing that a later cold start could load. The list data is stored separately ([2026-12-25-saved-want-lists-in-localstorage-per-account](2026-12-25-saved-want-lists-in-localstorage-per-account.md)). The Vercel free plan is close to its CPU limit.

## Decision

- **What is stored.** Only the HTML of `/offline`, `/want-list` and `/sets/{id}/missing` (cache `ccc-shells-v1`, keyed by path), plus the `/_next/static` and `/_next/image` files that HTML names (`ccc-assets-v1`). Never API responses, `/auth` pages, `/relay`, non-GET requests or requests with an `Authorization` header.
- **When.** The page asks for it (`SAVE_SHELL`) after a want list loads and its copy is written; `/offline` is also saved when the worker installs. A stored shell is fetched again when a save is requested and it is over 24 hours old or its variant (saved-list format, locale, theme) differs. If any named file can't be fetched, the shell is not replaced.
- **Registration.** Production builds only, and only once a token is stored (or a worker already controls the page).
- **Navigations** go to the network first. A 5-second limit, and treating a 5xx as a failure, apply only where the fallback is certainly useful: `/` when some list shell is stored, and a list path that has its own shell. Elsewhere only a failed fetch falls back. The fallback is the saved shell for that path, else a redirect to `/offline`, else the original failure.
- **Cleanup.** A static file no shell names is marked and deleted only after 24 more hours, so an open tab is not broken. `KEEP_SHELLS` removes every shell except `/offline` and the paths that still have a saved list.
- **Off switch.** Set `SWITCHED_OFF = true` in `sw.js` and `SERVICE_WORKER_ENABLED = false` in `service-worker.ts` in one deploy (a test keeps them opposite); clients then delete the `ccc-` caches and unregister. Both are needed, or the page registers the worker again. `/sw.js` is served with `Cache-Control: no-cache, no-store, must-revalidate`.

## Alternatives considered

- **Precache the build's file list.** It downloads every route.
- **Cache pages as they are visited.** In-app navigation requests no HTML.
- **Serve the `/offline` HTML under the requested URL** instead of redirecting. The App Router reads the path from the address bar and would not match it.
- **Next's experimental `useOffline`.** It doesn't cover a cold start.
- **Register for every visitor.** Signed-out visitors have no lists, and each would cost an extra `/offline` render. Current Chrome and Safari can install the app without a worker.

## Consequences

- Only the want lists and `/offline` open with no signal. Every other page ends on `/offline`, and so do links from a saved list to unsaved pages.
- A new page that should work offline must be added to the worker's path rules and must ask to be saved.
- A shell can be older than the current deploy; it keeps working because the files it names are kept with it.
- Deleting `sw.js` does not switch the worker off: the old one keeps running. Keep the switched-off version deployed for browsers that have not visited since.
- The real-browser check (`apps/web/scripts/offline-check.mjs`) ran in Chromium against a stub API. iOS is untested until the manual pass (backlog 5.6), and no second deploy was tried in a browser.
