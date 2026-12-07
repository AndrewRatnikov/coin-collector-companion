# The theme preference is a `ccc-theme` cookie read in the root layout, shared by one client provider

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** orchestrator run `run_20261206_215505` (implement `docs/design/2026-12-06_dark-theme.md`, Light / Dark / Match device switch)
- **Code:** `apps/web/src/lib/theme/theme-preference.ts`, `apps/web/src/lib/theme/theme-context.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/components/layout/theme-switcher.tsx`, `apps/web/src/lib/hooks/use-stored-sign-in.ts`

## Context

The user can choose Light, Dark or Match device. An explicit choice must paint correctly on the first byte with no flash, and three switches (desktop nav, phone account menu, signed-out phone footer) must always agree. The app already reads a `ccc-locale` cookie in the root layout ([2026-11-16-locale-cookie-read-in-root-layout](2026-11-16-locale-cookie-read-in-root-layout.md)), and every route is already dynamic.

## Decision

The preference (`light`, `dark`, `system`) is stored in the `ccc-theme` cookie (`path=/`, one year, `SameSite=Lax`). `layout.tsx` parses it on the server with `parseThemePreference` and renders `<html data-theme style={{ colorScheme }}>`; `system` renders no `data-theme` attribute, so CSS resolves it (see [2026-12-06-dark-theme-resolved-by-css-only](2026-12-06-dark-theme-resolved-by-css-only.md)). A client `ThemeProvider`, inside `I18nProvider`, holds the state. On a click it sets state, writes the cookie and updates `<html>` in the same call. `ThemeSwitcher` is the only control, with `toolbar` and `menu` variants. No provider gives a working default, so bare renders in tests keep working.

`theme-color` meta tags are rendered by `ThemeProvider` as React-hoisted `<meta>` elements, not through Next's `viewport` export, so React state is the single owner and the tags update on a click. The signed-out phone footer switch uses `useStoredSignIn()`, which is `null` until a client effect reads the stored token. The footer shows the switch only on `false`, so signed-in phones never see a duplicate and no API call is made.

## Alternatives considered

- `localStorage`: not readable on the server, so an explicit choice would flash.
- Storing the preference on the account: out of scope.
- Three independent switches each reading the cookie: they would disagree after a click.
- `generateViewport()` reading the cookie: Next owns those tags, so a click would have to mutate React-managed nodes.
- Showing the footer switch until a token is found: signed-in phones would briefly show two switches. Fetching `/auth/me` was rejected as an API call per page.

## Consequences

- The theme and the locale have separate cookies and providers.
- Signed-out phone users get the footer switch only after mount, not in the server HTML.
- `SiteNav` and `useStoredSignIn` run the same token check separately; fold them together if auth state is ever centralised.
- Tests that render `ThemeProvider` must unmount before removing hoisted `theme-color` metas, or React's deletion throws.
