# Dark theme: Warm walnut (2026-12-06)

Implementation brief for a dark theme across the whole web app, plus a Light / Dark / Match device switch. Reference markup is in this folder's artboards (listed under Design). They are static drawings with sample data: grey circles labelled "photo" stand in for real coin photos, and the nav bars are approximations, so keep the real `SiteNav`, `MobileTabBar`, `SiteFooter` and page chrome. **The token table under Rules is the source of truth for colours**; where an artboard differs from it by a shade, the table wins.

**Status:** Chosen: Option A (Warm walnut), 2026-12-06. Canvas: https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1. Other dark palettes were explored on the canvas; this brief covers only A. Implemented 2026-12-07.

**Reverses an earlier decision:** the app has shipped one fixed light theme on purpose. `apps/web/src/app/design-tokens.test.ts` asserts that `globals.css` has no `prefers-color-scheme: dark` ("Classical ships one fixed light theme"). This brief replaces that decision; that test assertion changes with it. Every light token value stays exactly as it is today, and the test's light-value assertions stay.

## Problem

Collectors sort coins and tick checklists in the evening and at shows in dim halls. The app is a bright light-grey page with no dark option, which glares on phones at night and ignores the device's dark setting. Dark mode is a basic expectation of a 2026 web app, and the app's warm grey-and-gold look carries over to a dark version without a redesign.

## Design

The dark theme is the same app with different colour values: same layout, fonts, sizes, spacing, radii and components. Warm walnut keeps the light theme's warm greys and gold and turns them down: a brown-black background, warm dark cards, ivory text, and the same gold accent.

### Theme switch (new)

- **Desktop (900px and wider), signed in and signed out:** in `SiteNav`'s right-hand group, immediately **before** the EN/ES `LanguageSwitcher`, a segmented control of three icon buttons in this order: Light (sun), Dark (moon), Match device (monitor). It copies the `LanguageSwitcher` look: 30px tall, `neutral-300` 1px border, radius `md`, each button 32px wide with a 16px stroke icon; the pressed one has a `text` background and a `bg`-coloured icon, the others a transparent background and a `neutral-700` icon. It is a `role="group"` labelled "Theme"; each button is a `<button>` with `aria-pressed`, an `aria-label` and a `title` tooltip (Copy). Artboards: [set page, desktop](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-desktop) (signed in), [signed out, desktop](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-signedout-desktop).
- **Phone (below 900px), signed in:** in `AccountMenu`, a new row **under** the Language row and before the separator above Log out: the word "Theme" on the left and the same three icon buttons on the right (40px wide each, 30px tall), built like the Language row (`role="group"` labelled "Theme", each button `role="menuitemradio"` with `aria-checked`). Like the Language row, it only shows below 900px. Artboard: [account menu, phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-menu-phone). (The small "new" label next to "Theme" on that artboard is a note for review, not part of the UI.)
- **Phone (below 900px), signed out:** the same three-icon control (32px buttons, as on desktop) on the right of `SiteFooter`'s row, with the visible label "Theme" before it; the group is labelled "Theme". It shows only when signed out and below 900px, so each visitor has exactly one switch on screen. Not drawn on the canvas; it looks like the desktop control.

### Pages

Every page of the web app takes the dark values, signed in and signed out: landing, catalog, coin pages, checklists, public sets, login/signup/password pages, dashboard, set pages, collection, want list, settings, glossary, privacy, admin, not-found and the global error page.

- **Set page album** ([desktop](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-desktop), [phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-phone)): background `bg`; the progress panel is `surface`; the progress track is `neutral-200` with an `accent` fill. **Owned** cards: well and body in `accent-100` with a solid 1px `accent-400` border, a filled `accent-700` check with an `on-accent` tick. **Missing** cards: well in `surface`, body in `card`, a dashed 1px `neutral-500` border, the coin greyed and faded to 50%, the title in `neutral-700`. The key-date badge is `accent-800` with `accent-100` text. Owned and missing still differ in lightness **and** border style, as in light. Filter chips: pressed = `text` background with `bg` text; others `neutral-400` border on transparent.
- **Coin page** ([phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-coin-phone)): the plate keeps its owned (`accent-100`, `accent-400` border) or neutral background. Coin photos are shown unchanged: no filter, dimming or inverting. The pair's front-disc ring takes the plate's background colour as today, so it reads on dark too. The magnifier button is `card` with a `neutral-400` border and `text` icon. The specs grid is `card` cells on `divider` lines.
- **Landing** ([signed out, desktop](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-signedout-desktop)): the eyebrow is `accent`; the primary call to action is `accent-700` with `on-accent` text; the secondary one is `card` with a `neutral-400` border; the gap demo sits on `surface`.
- **Forms** ([log in with error, phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-login-phone)): inputs are `card` with a `neutral-400` border and `text` text; focus is the existing 2px outline with 2px offset in `accent-700` (which is light gold in dark). The page-level error is `danger` text on `danger-bg` with a `danger-line` border. The **Continue with Google** button keeps Google's own colours (white, `#747775` border, `#1F1F1F` text) in both themes, as Google's branding rules require.
- **Menus, dialogs, sheets, toasts and the select-mode bar** ([account menu](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-menu-phone), [delete confirm](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-delete-phone), [select mode and toast](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-select-phone)): these float on `raised` with a 1px `neutral-300` border and the dark shadow. The select-mode action bar, the undo toast and the add-coins footer bar are `bar` in both themes (a dark bar in light, a slightly lifted `#35302a` bar in dark, never inverted to a light bar), with `on-bar` text, `on-bar-muted` secondary text and `bar-line` outline borders. The delete button in the confirm dialog is `danger-strong` with `on-danger` text. Scrims stay black at 40% in light and become black at 60% in dark.
- **Loading** ([set page loading, phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-loading-phone)): skeleton blocks are `neutral-200` with the existing pulse; card frames use `card` and a solid `neutral-300` border.
- **Empty states** ([My sets empty, phone](https://claude.ai/artifact/FKrd1qf3UZvs87e6MhQzD1#artboard-A-empty-phone)): the dashed panel is `surface` with a dashed `neutral-400` border; links in body text are `accent-800`, underlined.
- **Print** stays light: printing in dark mode prints the light theme.

## Rules

### R1. Tokens

Dark is a second set of values for the existing token names in `apps/web/src/app/globals.css`, plus the new tokens below (which get light values too). Components never pick colours by theme: no Tailwind `dark:` classes and no theme checks in components. A component written with tokens is right in both themes.

**New tokens** (light value / dark value):

| Token | Light | Dark | Replaces |
|---|---|---|---|
| `--color-card` | `#ffffff` | `#2a2622` | `bg-white` on boxes that sit in the page: inputs, list boxes, cards, secondary buttons, badges |
| `--color-on-accent` | `#ffffff` | `#1a1510` | `text-white` on `accent`/`accent-700`/`accent-800` backgrounds |
| `--color-raised` | `#ffffff` | `#35302a` | `bg-white` on everything that floats: menus, dropdown list boxes, dialogs, sheets, popovers |
| `--color-bar` | `#2d2b2b` (today's `neutral-900` bar) | `#35302a` | background of the select-mode action bar, the undo toast and the add-coins footer bar (today `bg-text`, so its light colour moves from `#201f1d` to `#2d2b2b`) |
| `--color-on-bar` | `#ffffff` | `#ede7dd` | text on those bars, and the hover colour of their muted text and outline borders |
| `--color-on-bar-muted` | `#d7d3d3` | `#b8afa3` | secondary text on bars (the Cancel button, today `text-neutral-300`) |
| `--color-bar-line` | `#9b9797` | `#7a7268` | outline-button borders on bars (today `border-neutral-500`) |
| `--color-lightbox-backdrop` | `#201f1d` at 94% | `#000000` at 94% | the coin lightbox backdrop (today `bg-text/94`) |
| `--color-danger-strong` | `#a3271f` | `#e06b5f` | background of destructive buttons |
| `--color-on-danger` | `#ffffff` | `#1a1815` | text on destructive buttons |
| `--color-success` | `#15803d` | `#7fc28f` | `text-green-700` |
| `--color-scrim` | `rgb(0 0 0 / 40%)` | `rgb(0 0 0 / 60%)` | `bg-black/40` |

**Every hard-coded colour in a component moves to a token**, not only the classes named above. `text-red-700` (17 uses) becomes `danger`; `bg-red-700` / `hover:bg-red-800` (the delete-account button) becomes `danger-strong`, with hover `color-mix(in srgb, var(--color-danger-strong) 86%, #000)`; `text-white` on a `danger` background becomes `on-danger`; the `border-white` rings on owned marks (`coin-card.tsx`, `status-toggle.tsx`) become `card`; arbitrary `rgba(…)`/hex shadows (for example in `add-coins-footer.tsx`) become `shadow-sm`/`md`/`lg`, whichever is closest; a button on a bar is `accent-700` with `on-accent` text. Anything else the Architect finds gets the token whose role matches and is listed in the plan. **Only two exceptions** keep literal colours in both themes: the Continue with Google button, and the coin lightbox's white controls (`text-white`, `border-white/35`, `text-white/80`).

**Dark values of existing tokens:**

| Token | Dark | | Token | Dark |
|---|---|---|---|---|
| `bg` | `#1a1815` | | `accent` | `#c99a4f` |
| `surface` | `#23201c` | | `accent-2` | `#c29550` |
| `text` | `#ede7dd` | | `accent-100` | `#3a2d19` |
| `divider` | `#ede7dd` at 13% | | `accent-200` | `#4d3b1f` |
| `danger` | `#f08b80` | | `accent-300` | `#6e5428` |
| `danger-bg` | `#3a1d1a` | | `accent-400` | `#a07a3c` |
| `danger-line` | `#7a3a33` | | `accent-500` | `#c99a4f` |
| `neutral-100` | `#23201c` | | `accent-600` | `#d0a256` |
| `neutral-200` | `#2f2b26` | | `accent-700` | `#d6a85c` |
| `neutral-300` | `#4a443d` | | `accent-800` | `#ecc887` |
| `neutral-400` | `#5f584f` | | `accent-900` | `#f6e2bb` |
| `neutral-500` | `#7a7268` | | `gold-1` / `gold-2` | `#b89a58` / `#8a6d35` |
| `neutral-600` | `#9a9186` | | `silver-1` / `silver-2` | `#a8a49e` / `#7c7872` |
| `neutral-700` | `#b8afa3` | | `copper-1` / `copper-2` | `#a77a59` / `#7a5238` |
| `neutral-800` | `#d3cbbf` | | `shadow-sm` | `0 1px 2px rgb(0 0 0 / 40%)` |
| `neutral-900` | `#e4ddd2` | | `shadow-md` / `shadow-lg` | `0 3px 10px rgb(0 0 0 / 45%)` / `0 12px 32px rgb(0 0 0 / 55%)` |

`accent-2-100` … `accent-2-900` take the same dark values as `accent-100` … `accent-900`.

The neutral and accent ramps run the other way in dark: low numbers are dark fills, high numbers are light text. That keeps today's usage right: `bg-neutral-100` stays a subtle fill, `text-neutral-700` stays readable secondary text, `bg-accent-100 text-accent-800` stays a tinted pill.

**Contrast (dark, checked with WCAG's formula):** `text` on `bg` 14.4:1; `neutral-700` on `card` 6.9:1; `neutral-600` on `card` 4.8:1 (the lowest text step that may be used for text); `accent-800` on `accent-100` 8.4:1; `on-accent` on `accent-700` 8.3:1; `accent` on `bg` 6.9:1; `danger` on `card` 6.2:1; `on-danger` on `danger-strong` 5.4:1; `success` on `card` 7.2:1; the dashed `neutral-500` missing-card border on `card` 3.2:1 (a non-text boundary, at least 3:1). `neutral-500` is never used for text in dark.

Hover colours built with `color-mix(… var(--color-accent) 86%, #000)` (13 uses) keep working in dark, giving a slightly darker gold under dark text, and need no change.

### R2. Which theme shows

- **Preference:** `light`, `dark` or `system`. The default, for every visitor without a saved choice, is `system`.
- **Saved** in a cookie `ccc-theme` (values `light`, `dark`, `system`), written by the client exactly as `ccc-locale` is (`path=/`, one-year `max-age`, `SameSite=Lax`). A missing or unknown value means `system`. Nothing is stored on the server or the account; the choice is per browser, and survives log out and log in.
- **Resolved theme:** `light` → light; `dark` → dark; `system` → whatever the device's `prefers-color-scheme` says, and it follows the device live: if the device switches while the page is open, the page switches at once without a reload.
- **First paint is already right**, with no flash of the wrong theme: the root layout reads `ccc-theme` on the server, as it reads `ccc-locale`, and renders `<html data-theme="light">` or `<html data-theme="dark">` for an explicit choice, and no `data-theme` attribute for `system`. The dark values apply to `:root[data-theme="dark"]`, and to `:root:not([data-theme="light"])` inside `@media (prefers-color-scheme: dark)`. So `system` is resolved by CSS alone, before any script runs.
- `<html>` also gets the matching `color-scheme` (`light`, `dark`, or `light dark` for `system`) so native controls, scrollbars and autofill match. The phone browser bar colour (`theme-color`) always matches the resolved theme: for an explicit choice the server renders a single `theme-color` tag from the cookie (light `#f3f2f2`, dark `#1a1815`); for `system` it renders two tags with those values, each with its `prefers-color-scheme` media query. Choosing in the switch updates the tag(s) at once, the same way.
- **Choosing in the switch** saves the cookie and changes `data-theme` (and `color-scheme`) on `<html>` at once, with no reload and no colour transition animation. Picking Match device removes `data-theme`.
- **Which button is pressed** shows the **preference**, not the resolved theme: with `system`, Match device is pressed even though the page is dark. The desktop switch and the phone menu row always agree (one shared state).
- Changing the language never changes the theme, and the reverse.
- **Print:** `@media print` always uses the light values, whatever the theme.

### R3. What does not change

- Light values (except the add-coins footer bar, which moves to `bar`, R1), fonts, type sizes, spacing, radii and layout.
- Coin photos (Commons photos, often on white): shown as they are, in both themes.
- The lightbox from the two-sided coins brief, which is already dark (`text` at 94% backdrop, white controls): its backdrop moves to `--color-lightbox-backdrop` (unchanged in light, `#000` at 94% in dark), its white controls stay white in both themes, and everything else stays as specified there.
- The Google sign-in button's colours.
- The 2px accent underline on the active nav item, the progress bar shape, and the owned/missing states' structure.

### R4. Analytics

No new analytics events. (`track()` has a closed event union; a theme event would need its own decision.)

## States

| Where | State | Width | Behaviour |
|---|---|---|---|
| Any page | Dark, signed in | 1280, 375 | As drawn on the set page artboards. |
| Any page | Dark, signed out | 1280 | Switch in nav before EN/ES, then Log in and Create account (`accent-700` / `on-accent`). Artboard `A-signedout-desktop`. |
| Any page | Dark, signed out | 375 | Switch in the footer row, labelled "Theme"; no switch in the header. |
| Account menu | Open, phone | 375 | Theme row under Language. Artboard `A-menu-phone`. |
| Set page | Loading | 375 (and 1280, same tokens) | Artboard `A-loading-phone`. |
| My sets | Empty | 375 | Artboard `A-empty-phone`. |
| Log in | Server error, focus in a field | 375 | Artboard `A-login-phone`. |
| Set page | Delete confirm | 375 | Artboard `A-delete-phone`. |
| Set page | Select mode, undo toast | 375 | Artboard `A-select-phone`. |
| Coin page | Owned, key date, with photos | 375 | Artboard `A-coin-phone`. Desktop has the same tokens in today's two-column layout. |
| Coin page | No photo (placeholder discs) | both | Placeholder discs use the dark metal tokens; numerals in the `-2` rim colour as today. |
| Any page | Error (global error, not-found) | both | Same layout; `bg`, `text`, `accent-700` buttons. |
| Any page | Longest translation (ES) | both | The switch is icon-only, so its width doesn't change in Spanish; the phone row label "Tema" is shorter than "Theme". |
| Any page | First load with Match device on a dark device | both | Dark from the first paint, no flash. |
| Any page | Print | — | Light values. |

## Components

- **Changed:** `apps/web/src/app/globals.css` (new tokens; dark values; print override), `apps/web/src/app/layout.tsx` (reads `ccc-theme`; `data-theme`, `color-scheme`, `theme-color`), `apps/web/src/components/layout/site-nav.tsx` (switch before `LanguageSwitcher`), `apps/web/src/components/layout/account-menu.tsx` (Theme row), `apps/web/src/components/layout/site-footer.tsx` (signed-out phone switch), every component with a hard-coded colour (`bg-white`, `text-white`, `text-red-700`, `text-green-700`, `bg-red-*`, `border-white`, `bg-black/40`, `bg-text` bars, arbitrary rgba/hex values; about 60 files: they move to the tokens in R1), `apps/web/src/app/design-tokens.test.ts` (the "one fixed light theme" assertion is replaced by assertions for the dark values).
- **New:** a theme switch component next to `apps/web/src/components/layout/language-switcher.tsx`, a theme cookie module like `apps/web/src/lib/i18n/locale-cookie.ts` (shared by the server layout and the client), and a small client state for the preference that the switch and the menu row share (like `I18nProvider` for locale).
- **Reused:** `LanguageSwitcher`'s look and the account menu's Language row pattern.
- **Unused after this:** none.

## API

None.

## Copy

New keys in the `common` area (next to `nav.languageLabel`), in `locales/en/common.ts` and `locales/es/common.ts`:

| Key | EN | ES |
|---|---|---|
| `nav.themeLabel` | Theme | Tema |
| `nav.themeLight` | Light | Claro |
| `nav.themeDark` | Dark | Oscuro |
| `nav.themeSystem` | Match device | Igual que el dispositivo |

`nav.themeLabel` labels the group (desktop) and is the row's visible label (phone). The other three are each button's `aria-label` and `title` tooltip. No other copy changes.

## Out of scope

- Saving the theme on the account or syncing it across devices.
- A different layout, new illustrations or new images for dark.
- Dark versions of coin photos, or any processing of them.
- Dark social images, Open Graph images, favicon or the PWA icon.
- Emails (password reset), which stay as they are.
- The Google sign-in button's look.
- A high-contrast theme or more than one dark palette.

## Handoff for `/run-dev`

Render review must see, in dark (`ccc-theme=dark`) unless stated:

| Route | State | Look for |
|---|---|---|
| `/sets/{id}` | signed in, album with owned and missing coins, 1280 and 375 | Owned cards gold-tinted with a solid border, missing cards dashed and faded; no white boxes anywhere; switch shows Dark pressed |
| `/sets/{id}` | select mode with two selected, then mark owned, 375 | `raised` action bar and toast, readable text, no light bar |
| `/sets/{id}` | delete confirm open, 375 | `raised` dialog, `danger-strong` button with dark text, 60% scrim |
| `/catalog/{coinId}` | photo coin and placeholder coin, 1280 and 375 | Photos unchanged; placeholder discs dark-tuned; magnifier button `card` |
| `/` | signed out, 1280 and 375 | Switch before EN/ES at 1280, in the footer at 375; hero, buttons and gap demo dark |
| `/login` | after a wrong password, 375 | Danger message readable; Google button still white |
| `/dashboard` | empty and with sets, 375 | Dashed empty panel on `surface`; list boxes `card` |
| `/dashboard` | `ccc-theme` absent, device dark | Dark at first paint, Match device pressed |
| `/dashboard` | `ccc-theme=light`, device dark | Light; Light pressed |
| `/want-list` | print preview | Light values |

The Architect must not decide differently on: no `dark:` classes and no theme branching in components (R1); `system` resolved by CSS so there is no flash (R2); the cookie name and values; print stays light; light values unchanged (the one exception is the add-coins footer bar, R1).
