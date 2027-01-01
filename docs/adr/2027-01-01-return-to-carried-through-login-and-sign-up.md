# Log-in and sign-up carry a `returnTo` path, checked by the shared `sanitizeReturnTo`, and a new account lands on the naming step instead of getting a copy automatically

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_144731` (a way in for signed-out visitors, growth backlog 4.3; `returnTo` was specified by the task)
- **Code:** `apps/web/src/lib/auth-flow.ts`, `apps/web/src/app/login/page.tsx`, `apps/web/src/app/signup/page.tsx`, `apps/web/src/components/auth/signup-cta.tsx`, `packages/shared/src/index.ts`

## Context

A signed-out visitor on a checklist, a collector's set or a coin page had no usable way in: a "Log in to clone this set" sentence, nothing at all, or "Log in to record this coin". `/signup` always ended on `/dashboard`, and so did a password sign-in on `/login`, so the visitor lost what they had been looking at.

A destination taken from the URL is an open-redirect risk. Google sign-in already guarded its own `returnTo` with the shared `sanitizeReturnTo` on the API and on `/auth/callback` ([2026-12-02-google-sign-in-proves-identity-only-auto-link-verified-email](2026-12-02-google-sign-in-proves-identity-only-auto-link-verified-email.md)).

## Decision

- The visitor buttons (`SignupCta`) link to `/signup?returnTo=<path>`, with a "Log in" link to `/login?returnTo=<path>` under them. On a checklist or a collector's set the path is the existing `/sets/new?cloneFrom=canonical|user&cloneFromId=<id>` step (`startSetPath`); on a coin page it is `/catalog/<coinId>`.
- After sign-up the person therefore lands on the step that names and creates the copy. Nothing is created for them.
- `/login` and `/signup` read `returnTo` from `window.location.search` in a mount effect, through `readReturnTo`, and use it after a password sign-in, after registration, in the Google sign-in link and in the link from one page to the other.
- Every value goes through `sanitizeReturnTo` before it becomes a redirect or a link: only a string of at most 512 characters that starts with a single `/`, with no backslash, control character or whitespace. Anything else becomes `/dashboard`.
- `signupHref` and `loginHref` leave the parameter off when the checked value is `/dashboard`.

Any new redirect after authentication must use these helpers, never the raw query value.

## Alternatives considered

- **`useSearchParams`:** needs a Suspense boundary on both pages and breaks the match between server HTML and the first client render.
- **Keeping the destination in `sessionStorage`:** lost across Google sign-in and new tabs, and harder to test.
- **Creating the copy automatically after sign-up:** skips the naming step the task asks for and would need a new API path.

## Consequences

- One rule now covers every redirect after log-in, registration and Google sign-in, with no API or database change.
- The target is only as durable as the URL. The forgot-password link does not carry it, and neither do the site navigation's log-in and sign-up links or the redirect that `RequireAuth` makes to `/login`; those paths end on `/dashboard`.
- `returnTo` is read after mount, so the server HTML and the first client render always hold the plain `/login` and `/signup` cross links.
- `sanitizeReturnTo` accepts any in-app path, not a list of known routes, and does not decode percent-encoded sequences. Tightening it changes the API and the web app together.
