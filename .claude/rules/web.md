---
paths:
  - "apps/web/**"
---

# apps/web (Next.js 16 + React 19 + vitest + RTL + jsdom) gotchas

## Tests that fail for environment reasons, not logic
- **`<input type="email">` blocks submit in jsdom** when the value fails native email validation (e.g. `'not-an-email'`): `onSubmit` never fires and `waitFor` just times out. For "server rejects this email" cases, use a value the browser accepts but `class-validator` `IsEmail()` rejects, e.g. `'user@localhost'`.
- **`use(promise)` inside `<Suspense>` never re-renders after resolving** in this test environment (reproduces 100%, works in a real browser). This breaks the standard `use(params)` pattern for App Router dynamic routes. Use `useEffect` + `useState` (`params.then(p => setX(p.id))`) instead, and render a minimal shell until the value is non-null. Do this for every `[param]` route.
- **Advance fake timers inside `act()`.** A bare `await vi.advanceTimersByTimeAsync(ms)` fires the timer, but the state update it triggers (e.g. `useSlowLoading`'s `setElapsed(true)`) is never rendered before the assertion: outside `act`, React hands it to its Scheduler, which captured the real `setImmediate` before `vi.useFakeTimers()` ran. The element (e.g. `server-waking-notice`) is simply missing. Wrap the advance: `await act(async () => { await vi.advanceTimersByTimeAsync(ms); })` or `act(() => { vi.advanceTimersByTime(ms); })`, as `app/catalog/[coinId]/server-waking.test.tsx` does.
- **`toHaveValue` on an `<input type="number">` returns a number.** `expect(get('coin-search-year')).toHaveValue('1960')` fails with "Expected 1960 (string), Received 1960 (number)" even when the field shows 1960. Assert the number: `toHaveValue(1960)`. Text inputs and selects still return strings.
- **`user.clear()` + `user.type()` on a pre-filled controlled input appends** instead of replacing ("My Wheat CentsRenamed Set"). Use `fireEvent.change(input, { target: { value: 'new' } })` to replace a value wholesale.

- **Don't remove React-hoisted `<meta>`/`<link>` tags in `afterEach` before unmounting.** React 19 hoists `<meta>` rendered by a component (e.g. ThemeProvider's `theme-color`) into `document.head` and removes it on unmount with `parentNode.removeChild`, with no null check. Vitest runs the test file's `afterEach` before RTL's auto-cleanup, so deleting those tags by hand first makes the unmount throw a TypeError. Call `cleanup()` from `@testing-library/react` first in that `afterEach`, or only clear the tags in `beforeEach`.
- **A `vi.fn` mock's arguments are typed from its implementation.** `vi.fn(() => 'x')` gives `mock.calls` the type `[][]`, so reading `mock.calls[0][0]` fails web typecheck (`TS2493: Tuple type '[]' of length '0' has no element at index '0'`). Adding an unused `_blob` parameter fails lint instead, because `no-unused-vars` doesn't exempt `_` names here. Type the mock explicitly: `vi.fn<(blob: Blob) => string>(() => 'blob:rows')`. This is the vitest version of the jest note in `api.md`.
- **Source-scanning tests must allow `_` before a CSS function.** Tailwind arbitrary values use `_` for spaces (`shadow-[0_8px_24px_rgba(...)]`), so a lookbehind like `(?<![\w-])rgba\(` misses them, because `\w` includes `_`. Use `(?<![A-Za-z0-9-])` instead (see `app/theme-colors.test.ts`).

## Component patterns
- **Tailwind spacing steps 1, 2, 3, 4, 6 and 8 are not the stock values.** `globals.css` overrides `--spacing-*` (4.6, 9.2, 13.8, 18.4, 27.6, 36.8px), so `gap-6` or `p-6` gives 27.6px, not 24px. When a design brief names an exact pixel value, write it out (`gap-[24px]`) or check the override first.
- **Don't seed editable local state from query data with `useEffect`.** The first render after data arrives paints the stale initial value, and RTL's `waitFor` can resolve on that paint, which makes the test flaky. Use the render-time "adjust state" pattern instead: keep a ref of the last-synced query result, and when it differs, call the setter during render. (Hit in `sets/[id]/page.tsx`'s rename input.)
- **`fieldErrorsFrom(details, fields)` should only run on HTTP 400.** It matches messages by field-name prefix, so a 409 like `"Email already registered"` gets misrouted into the email field. Only the `ValidationPipe`'s 400 returns per-field messages; treat every other status as a page-level error.
- **Catalog query data can be the previous filters' result.** `useCatalog` uses `placeholderData: keepPreviousData`, so right after a filter change `data` (and the rendered `catalog-empty` / result list) still belongs to the old filters. An effect that reacts to "what the query returned" (analytics, auto-redirects, focus moves) must also check `!isPlaceholderData`, or it attributes the old result to the new filters. Tests can force the case by returning `isPlaceholderData: true` from the mocked hook.

## `apiFetch` (`src/lib/api-client.ts`)
- On a 401 with a token attached, it first tries one silent `POST /auth/refresh` + retry, then clears the token and redirects to `/login`.
- Some guarded mutations legitimately return 401 without the session being invalid (e.g. `PATCH /auth/password` for a wrong current password). Their API wrapper must pass the third argument `{ skipAuthRedirectOn401: true }`, otherwise a typo logs the user out. Reuse this opt-out; don't invent a new mechanism.

## `vi.resetModules()` does not reset `vi.mock` instances
Symptom: a test that calls `vi.resetModules()` and re-imports a module twice reads `mock.calls[0]` and sees the first import's call. Cause: the `vi.mock(..., () => ({ default: { fn: vi.fn() } }))` factory result is cached in Vitest's mock registry, so both imports share the same `vi.fn()`. Fix: assert on `toHaveBeenLastCalledWith` / `mock.calls.at(-1)`, or `mockClear()` between loads.

## Spanish number grouping
Symptom: a 4-digit number prints as "1000" in Spanish where the copy needs "1.000". Cause: `Intl.NumberFormat('es')` leaves out grouping for 4-digit numbers (CLDR minimum grouping digits = 2). Fix: pass `{ useGrouping: 'always' }` when the copy needs a separator at 1,000; the plain form is right for tables that follow locale defaults.
