# Google sign-in only proves identity: verified emails auto-link, state and PKCE live in a signed cookie, and no token travels in a URL

- **Status:** Accepted
- **Date:** 2026-12-02
- **Source:** orchestrator run `run_20261202_211025` ("Continue with Google"; the user decided in chat on 2026-12-02 to keep the hand-rolled auth, auto-link by verified email, use a cookie instead of a session, and keep tokens out of URLs)
- **Code:** `apps/api/src/auth/google-sign-in.service.ts`, `apps/api/src/auth/google-auth.controller.ts`, `apps/api/src/auth/google-auth.client.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/configure-app.ts`, `apps/api/prisma/schema.prisma`, `apps/web/src/app/auth/callback/page.tsx`, `packages/shared/src/index.ts`

## Context

The app has hand-rolled email/password auth: a 15-minute access token and a rotating, httpOnly refresh cookie issued by `TokenService.issue`. Users asked for "Continue with Google". Whatever is added must end in that same session model, must not add server-side session storage (the API is stateless), and must not leak credentials through browser history, logs or `Referer`. Existing password users may also have a Google account with the same email.

## Decision

Google only proves who the user is. The API then issues the same access token and refresh cookie as `POST /auth/login`.

- **Flow.** `GET /auth/google` and `GET /auth/google/callback` (`@Public`, throttled 5 per minute like login) run an OAuth code flow with PKCE (S256) and a nonce. The code is exchanged and the ID token verified (signature, audience, issuer, expiry; the service also compares the nonce) by `google-auth-library`, pinned exactly at `11.3.4`, behind a `GoogleAuthClient` interface so tests inject a fake. If `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` or `GOOGLE_REDIRECT_URI` is unset, both routes return 404.
- **State in a cookie, not a session.** State, PKCE verifier, nonce and the validated `returnTo` are stored as JSON in one cookie `googleOAuthState`: signed (`cookieParser(process.env.JWT_SECRET)` in `configure-app.ts`, so no new secret), httpOnly, `SameSite=Lax`, `Path=/api/v1/auth`, 10 minutes, `Secure` in production. The callback clears it on every outcome, so a replayed callback fails the state check. The refresh cookie stays unsigned.
- **No tokens in URLs.** On success the callback sets the refresh cookie and redirects to `${FRONTEND_URL}/auth/callback?returnTo=...` (plus `&new=1` only for a newly created user). The web page `/auth/callback` calls the existing `POST /auth/refresh` to get the access token. On any failure the redirect is `${FRONTEND_URL}/login?error=<code>` with one of `cancelled`, `state`, `unverified`, `failed`. No token or email is placed in a URL. `returnTo` goes through one shared `sanitizeReturnTo` (`packages/shared`) on both API and web.
- **Resolution order** (`resolveUser`): (a) a `UserIdentity` with this `sub` signs that user in, even if Google now reports the email unverified; (b) otherwise, if `email_verified` is false, refuse (`unverified`); (c) otherwise a user with the same email (case-insensitive) gets the identity linked and signs in, unless that user already has a Google identity, in which case refuse (`failed`); (d) otherwise create a user with `passwordHash` null plus the identity.
- **Accounts without a password.** `User.passwordHash` is nullable and a new `UserIdentity` table (unique on `provider`, `providerUserId`; cascade on user delete) holds the link. `POST /auth/login` for a null hash returns the same generic invalid-credentials error. `PATCH /auth/password` accepts a missing `currentPassword` only when the hash is null ("set a password"). `DELETE /auth/account` takes `{ confirmEmail }` instead of `{ password }` only when the hash is null. `GET /auth/me` adds `hasPassword` and `providers`; `hasPassword` comes from a separate `count` query so the hash is still never selected.
- **Analytics.** `user_signed_up` gains a closed `method: 'password' | 'google'`, fired for Google by `/auth/callback` only when `new=1` is present.

## Alternatives considered

- **A hosted auth service, or Passport's Google strategy with `express-session`:** adds a session store and a dependency for one redirect, and a second session model beside the refresh token. Rejected.
- **Google Identity Services one-tap posting an ID token to the API:** driven by the frontend, harder to keep the same cookie flow and Google's button branding. Rejected.
- **Passing the access token in the redirect URL or fragment:** leaks into history, logs and `Referer`. Rejected.
- **Asking the user to confirm linking to an existing account:** an extra screen, and a Google-verified email already shows control of the address. Rejected.
- **A separate cookie-signing secret:** one more variable to manage; `JWT_SECRET` is already required. Rejected.
- **A random unusable password hash for Google-only users:** hides the state from `/auth/me` and blocks "Set a password". Rejected for a nullable column. Re-authenticating with Google before deletion was also rejected as a second round trip for a rare action.

## Consequences

- Auto-linking trusts Google's `email_verified`. A Google Workspace admin who can mint addresses for a domain could claim an existing password account with that address. Accepted for a consumer app; revisit if the user base includes such domains or if another provider is added.
- This amends [2026-10-01-account-deletion-is-a-hard-delete](2026-10-01-account-deletion-is-a-hard-delete.md): its "takes `{ password }`" clause now applies only to accounts with a password. The deletion itself is unchanged, and `UserIdentity` rows cascade with the user.
- The migration only relaxes a NOT NULL and adds a table, so Render can apply it before the new code starts; old code never sees a null hash or reads `UserIdentity`.
- Every `bcrypt.compare` call site must handle a null hash explicitly. `password-reset.service.ts` has none, so forgot/reset works unchanged and sets a first password.
- "Set a password" goes through `changePassword`, which revokes all refresh tokens, so the browser signs in again once the access token expires.
- Both routes share login's 5-per-minute limit; a user who cancels and retries several times in a minute gets a raw 429 from the API.
- Only one Google identity per user, and one provider; the identity email is stored at link time and not updated.
- `/auth/callback` runs its refresh once (a `useRef` guard); a second call with the same cookie would trip refresh-token reuse detection.
- `/privacy` (EN and ES) now says Google sign-in shares name, email and Google account id, and that only the email and account id are stored. Creating the Google OAuth client and setting the env vars in Render and Vercel is a pending manual step.
