# Report a data issue on a catalog coin, with an admin Reports queue (2026-12-15)

Implementation brief for a way for signed-in collectors to say "this coin's data is wrong", for them to follow what happened to their report, and for admins to review reports. The artboards in this folder are static drawings with sample data (the coins, values, emails and replies are invented). Their nav bars, coin discs and icons are approximations: keep the real `SiteNav`, `MobileTabBar`, `CoinPlate` and `CoinPair`. Use the app's tokens; don't hard-code hexes.

**Status:** Chosen: Option A (One link, one drawer; reports grouped by coin), 2026-12-15, with the form in a drawer instead of a centered dialog. Canvas: https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx. Other options were explored on the canvas; this brief covers only A.

It needs the PRD and system design changes at the end of this brief first.

## Problem

The catalog holds thousands of coins imported from Wikipedia, US Mint pages and Commons, so some mintages, key-date flags, mint marks, specs and photos are wrong. A collector who notices one can only write in the Settings feedback form, which no admin screen reads. The gap view is only as true as the catalog, so wrong data has to be reported, reviewed and fixed at the source.

## Design

"Report" below is one row in the new table: one coin, one reporter, one category. "Admin" is a user whose role is `admin` in the database, as today.

### Coin page (`/catalog/[coinId]`)

[Desktop, drawer open](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-Main), [phone, sheet open](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-coin-phone), [your reports on the page](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-coin-line-phone).

1. **"Report a data issue" link (new).** At the end of the Specifications section, after the "Text from Wikipedia" attribution line: a flag icon and the underlined text, 13px, `neutral-800`, with at least a 44px tall target. Same place on phone. It opens the report drawer with no category chosen.
2. **"Report a photo issue" link (new).** At the end of the photo caption (`coin-detail-attribution`), after " · ". It opens the drawer with "Wrong photo or wrong side" chosen. It is left out when the caption says "No photo of this side yet."
3. **"Your reports on this coin" card (new).** Only for a signed-in user who has at least one report on this coin that R18 shows. Placed after the Specifications section's link, before "In checklists" (on desktop, in the right column). `card` background, `neutral-300` border, radius 7px, 12px 14px padding. One block per report, newest first, divided by a 1px `neutral-200` line: "Your report: {category}" with the status pill at the right; the admin's reply in quotes when there is one; under a Fixed report, "The page shows the new value once the catalog is updated."; then one "See all your reports" link to `/catalog/mine/reports`.
4. **The ownership panel, the sticky bar, "Your coin" and "In your sets"** don't change.

### The report drawer

Desktop (900px and wider): the existing `Sheet` on its right side, 480px wide, full height, with a title row ("Report a data issue", the coin's title and eyebrow under it, × at the right), a scrolling body and a pinned footer. Phone (under 900px): the existing bottom `Sheet` with the same body and footer. Top to bottom:

1. **"What looks wrong?"** A radio group in one bordered box, one row per category in R2's order. Each row shows the category's label and, where R3 gives one, the coin's current value at the right in IBM Plex Mono ("now 4,840,000"). The chosen row gets an `accent-100` background and, under it, its "correct value" field (R4).
2. **Source link (optional).** A text input.
3. **Anything else we should know? (optional).** A text area with a counter "{n} / 1,000" under it at the right.
4. **Footer:** "Only you and the catalog editors see this. A report doesn't change the coin straight away: an editor checks it first." (phone: the first sentence only), then Cancel and "Send report" on desktop, a full-width "Send report" on phone.

After sending, the drawer's body and footer are replaced by the sent view ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-sent-phone)): a check mark, "Thanks, your report is in", a line on where to follow it, a summary box (category, the suggested value if any, the Open pill), then "Done" (closes) and "See your reports" (goes to `/catalog/mine/reports`).

When the user already has an open report on the coin, the drawer opens on that report instead of the form ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-existing-phone)), with "Report a different problem" in the footer (R9).

### My submissions › Reports (`/catalog/mine/reports`, new)

[Phone](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-my-reports-phone). `/catalog/mine` gains tabs under its heading, styled like `SettingsTabs`: "Coins" (`/catalog/mine`, today's list, unchanged) and "Reports" (`/catalog/mine/reports`). The heading stays "My submissions" on both. The Reports list uses the My submissions row layout: the coin's eyebrow and title (a link to the coin page) at the left, the status pill at the right; under them "{category} · You suggested {value} · {date}" (the suggested part only when there is one); then the admin's reply, prefixed "Editor:", with a 2px `neutral-300` line at its left. Desktop: the same list inside the page's 1080px column.

### Admin › Reports (`/admin/reports`, new)

[Desktop](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-admin-desktop), [phone](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-admin-phone), [nothing open](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-admin-empty-phone).

1. **Heading and tabs.** Both admin pages get the heading "Admin" and tabs under it, styled like `SettingsTabs`: "Submissions" (`/admin/submissions`) and "Reports" (`/admin/reports`), the latter with a pill "{n} open" (R17) on both pages. The Reports page takes the number from its list's `openCount`; the Submissions page reads it from `GET /admin/reports/open-count`. The account menu's Admin item still goes to `/admin/submissions`.
2. **Filters.** Status chips Open, Fixed, Won't fix, Duplicate, All, built like `AdminSourceFilter` (a radio group with arrow keys). A "Category" select at the right on desktop, full width under the chips on phone: "All categories" then R2's labels.
3. **Notice**, on a `surface` panel: "Reports never change the catalog. To fix one, correct the coin in its fixture file (and its saved source), run the import, then mark the report Fixed. The reporter sees "Fixed" with your reply; the page shows the new value after the import."
4. **Summary line:** "{coins} coins · {reports} reports · oldest first" (R22).
5. **One card per coin** (`card`, `neutral-300` border, radius 7px): the coin's title (16px semibold), its eyebrow and subtitle, the count pill (R22), the source tag (R24), and "Open coin page ↗" at the right (opens `/catalog/{id}` in a new tab). Under it, in IBM Plex Mono 12px, the coin's current values (R23). For a user-submitted coin, the note in R24. Then one row per report.
6. **Report row:** the category pill; for a category with a value, "{shown} → **{suggested}**" (R5) in mono; the reporter's email and the date at the right; the note; the source link (opens in a new tab). For an open report: Mark fixed, Won't fix and Duplicate (secondary buttons). Choosing one opens, under the row, a reply form on a `neutral-100` panel: "Reply to the reporter (optional)", a text area, the hint "Fixed in fixtures, live after the next import." (Mark fixed only), then a primary button named after the action ("Mark fixed", "Mark won't fix", "Mark duplicate") and Cancel. A resolved report shows its status pill and reply instead, and one secondary button "Reopen".

## Rules

**Reports**

- **R1. A report never edits the catalog.** No endpoint added here writes a `Coin` column. Fixing data stays in the fixture files and the offline import.
- **R2. Categories,** in this order, stored as these keys: `photo` "Wrong photo or wrong side", `photo_licence` "Photo licence or attribution", `mintage` "Mintage", `key_date` "Key-date flag", `year` "Year", `mint_mark` "Mint mark or variety", `specs` "Specs (diameter, weight, thickness, material)", `duplicate` "Duplicate of another coin", `other` "Something else". In the drawer the specs row reads "Specs" and shows its values; the long label is used in the admin category select and on My submissions.
- **R3. Current value beside a category** (the drawer's "now …", and the admin's "shown" value): `mintage` the mintage in the page language's number format, or "not recorded"; `key_date` "Yes" or "No"; `year` the year; `mint_mark` the mint mark and the variety joined with " · ", leaving out an empty one, "none" when both are empty; `specs` diameter, weight, thickness and material as on the Specifications table, joined with " · ", leaving out missing ones, "not recorded" when all four are missing. `photo`, `photo_licence`, `duplicate` and `other` show none.
- **R4. Correct value field,** shown only under the chosen category, always optional:
  - `mintage` "Correct mintage": in both languages, digits with spaces, commas or points allowed between groups of 3 digits ("484,000", "484.000", "484 000", "1,000,000"); anything else is an error. A whole number from 0 to 10,000,000,000. Numeric keypad. The browser removes the separators before sending; the API accepts only plain digits for a mintage or a year and answers 400 otherwise.
  - `year` "Correct year": a whole number from 1700 to the current year plus 1. Numeric keypad.
  - `key_date` "Should it be a key date?": a select, "Yes" / "No", with no default.
  - `mint_mark` "Correct mint mark or variety": text, at most 60 characters.
  - `specs` "Correct values": text, at most 120 characters, placeholder "for example 19.00 mm, 3.11 g".
  - `duplicate` "Link to the other coin": text, at most 500 characters.
  - The other categories have no field.
  The value is stored as text (`suggestedValue`): a mintage or year as plain digits, a key date as `yes` or `no`, the rest as typed after trimming. Changing the category clears what was typed in the field.
- **R5. Shown value is saved with the report.** On create the API stores the coin's R3 value for that category (`shownValue`, plain text, mintage as plain digits) so the admin sees what the reporter saw even after the import changed it. Admin rows show `shownValue` formatted like R3, an arrow, and the suggested value; with no suggested value, only the shown value; with neither, nothing.
- **R6. Source link:** optional, trimmed, at most 500 characters. It must be an `http` or `https` URL whose host contains a dot. Shown as a link everywhere with `rel="noopener noreferrer nofollow"` and `target="_blank"`, displayed without the scheme and cut with an ellipsis to one line.
- **R7. Note:** optional plain text, never turned into links or markup, line breaks kept. Trimmed on send; empty after trimming is no note. At most 1,000 characters after trimming (JavaScript string length). It is required for `other`: "Tell us what's wrong."
- **R8. Category is required.** Send with no category sends nothing and shows "Choose what looks wrong." under the group.
- **R9. One open report per coin and category.** A user can't have two open reports on the same coin with the same category (a partial unique index; the API answers 409). When the drawer opens and the user has any open report on the coin, it shows the newest of them in the already-reported view. "Report a different problem" switches to the form, where the categories the user already has an open report for on this coin are disabled, with "(already reported)" after their label. When all nine are taken the button is not shown. If the drawer was opened from "Report a photo issue", the form opens with "Wrong photo or wrong side" still chosen, unless that category is one already reported, in which case nothing is chosen.
- **R10. Reporters are never told about other users' reports** on the same coin. Only admins see counts.
- **R11. Who can report:** signed-in users. The links are shown to everyone. Both are rendered on the server as real `<a href="/login">` links, so without JavaScript, before hydration, and for a signed-out visitor they go to `/login` (no return to the coin afterwards, see Out of scope). After mount, once the stored token says the visitor is signed in (as `isLoggedIn` does today), a click is intercepted (`preventDefault`) and opens the drawer instead. The links and the card are left out on a coin whose `status` is not `approved` (the submitter's own pending or rejected coin, which only they see).
- **R12. Rate limit:** at most 5 requests to `POST /catalog/:id/reports` per hour per client, with the same plain `@Throttle({ default: { limit: 5, ttl: 3_600_000 } })` as feedback. Every request to that endpoint counts, whatever its answer (201, 400, 404 or 409); reading and admin actions don't. The form's own checks (R4, R6–R9, R13) keep most rejected requests from being sent.

**Sending**

- **R13. Validation** runs when a field loses focus and again on Send; an error clears as soon as the value is valid. Send with errors sends nothing and moves focus to the first field with an error. A note over the limit is never cut: the counter turns `danger` and the error shows.
- **R14. Not optimistic.** While sending, the fields and buttons are disabled, Send shows a spinner and "Sending…", and closing the drawer (×, scrim, Escape) does nothing. After 3 seconds the existing "Waking the server" text appears above the button (`useSlowLoading`). On 201 the sent view shows, the queries for the user's reports refetch, and the card on the coin page appears or updates. On 409 the drawer shows R9's view with fresh data. On 429 the form stays with its values and shows the rate-limit alert. On 400 the API's field messages go to their fields when `fieldErrorsFrom` matches them, else to the failure alert. On any other failure (network, 5xx) the form stays with its values, shows the failure alert, and Send reads "Try again".
- **R15. Closing.** Cancel, ×, the scrim and Escape close the drawer. If anything was typed or chosen and not sent, they first ask "Discard your report?" in the existing `ConfirmDialog` ("Discard" / "Keep editing"). The sent view and R9's view close without asking. Leaving the page discards silently. Crossing 900px while the drawer is open keeps it open with its values, as the right drawer or the bottom sheet for the new width. Focus returns to the link that opened it.
- **R16. Analytics:** one event, `data_report_sent`, with `{ category }` only, sent on 201. Never the note, the link, the suggested value or the coin. Added to the closed union in `lib/analytics.ts`.

**Following up**

- **R17. Statuses:** `open` (new reports), `fixed`, `wont_fix`, `duplicate`. Pills: "Open", "Fixed", "Won't fix", "Duplicate", all in the existing status pill style (`accent-100` background, `accent-800` text). "Duplicate" means this report repeats another report; it says nothing about the coin. The admin tab's "{n} open" pill counts all open reports; it is hidden at 0.
- **R18. Coin page card** shows the user's reports on this coin that are open, or were resolved in the last 30 days (by `resolvedAt`). My submissions › Reports shows all of the user's reports, newest sent first (`createdAt` descending, ties by id).
- **R19. Admin reply** is optional plain text, at most 1,000 characters, trimmed, line breaks kept. The reporter sees it on My submissions and on the coin page card. Reopen sets the status back to open and clears the reply and `resolvedAt`.
- **R20. No email or in-app notifications.** The reporter sees changes the next time they open one of those pages.

**Admin queue**

- **R21. Filters** live in the URL: `?status=open|fixed|wont_fix|duplicate|all` (anything else, or none, is open) and `?category=<key>` (anything else, or none, is all). Changing a filter replaces the URL, like `?source=` on Submissions.
- **R22. Grouping and order.** Reports matching both filters are grouped by coin. Groups are ordered by their oldest matching report's `createdAt`, oldest first; ties by coin id. Reports inside a group are oldest first. The count pill reads "{n} open" under the Open filter and "{n} reports" ("1 report") otherwise, counting the group's matching reports. The summary line counts groups and matching reports. The API returns at most 200 matching reports; when there are more, the summary line ends with "· showing the oldest 200".
- **R23. Current values line:** mintage, key date, mint mark, variety, diameter, weight, thickness, material, and which photos exist ("Photos: obverse, reverse", "Photos: two-sided", "No photos"), with "not recorded" for a missing value, read from the coin as it is now.
- **R24. Source tag.** "From fixtures" when the coin has no submitter; "User-submitted" when it has one. On a user-submitted coin the card adds, in `accent-800` 12px: "This coin came from a user submission. If no fixture file has it, the import can't correct it: add it to a fixture (the next import then updates it), or close the report with a reply." The API returns only a yes/no `userSubmitted`, never the submitter.
- **R25. Resolving.** Each action is one `PATCH` with the new status and the reply. The row stays in place, disabled, until the API answers; on success the admin list query and the open count refetch, and the row stays disabled until the refetch has finished. The fresh list decides everything: a report that no longer matches the status filter is gone, a coin card with no reports left disappears, and the summary line, count pills and the tab's open pill show the new numbers. A polite live region says "Report marked fixed." (or won't fix, duplicate, reopened). On failure the reply form stays with its text and shows the same error messages as `SubmissionReviewItem` (403, 409, 400, other).
- **R26. Reporter's email** is shown to admins only, in the report row. A reporter whose account is deleted takes their reports with them (cascade).

**Privacy**

- **R27.** The note, link, suggested value, shown value and reply are returned only to their reporter (`GET /reports/mine`) and to admins. They never appear in server-rendered HTML, metadata, JSON-LD, the sitemap, `llms.txt`, social images, URLs, analytics or API logs. The coin page stays server-rendered: the link and the drawer are client-side and add nothing to the server HTML beyond the link itself.

## States

| State | Behaviour |
|---|---|
| Drawer, nothing chosen | All rows plain, no correct-value field. Desktop and phone alike. |
| Category chosen ([desktop](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-Main), [phone](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-coin-phone)) | The row is highlighted and its field appears under it (R4). |
| Validation errors, Spanish ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-errors-es-phone)) | `danger` border on the field and the message under it; the over-long note's counter in `danger`. The longest Spanish labels wrap; nothing is cut at 375px. |
| Sending, server waking ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-sending-phone)) | R14. |
| Sent ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-sent-phone)) | The sent view; focus moves to its heading. |
| Send failed ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-failed-phone)) | A `danger` alert above the footer, values kept, "Try again". |
| Too many reports ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-limited-phone)) | An `accent` alert (`accent-100` background, `accent-400` border, `accent-800` text), values kept, Send stays enabled. |
| Already reported ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-existing-phone)) | R9. While the user's reports are still loading, the link opens the drawer with a skeleton body; if they fail to load, the form opens (a 409 on send then shows R9's view). |
| Signed out | The links show and go to `/login`; no card. |
| Pending or rejected coin | No links, no card (R11). |
| Coin page loading, error, not found | As today; the links appear with the Specifications section. |
| Coin page card ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-coin-line-phone)) | Shown after the user's reports load; nothing while loading or when they fail to load. |
| Long note or reply | Shown in full with line breaks in My submissions, the card and the admin row; long words wrap (`overflow-wrap: anywhere`). |
| My submissions › Reports: loading, error, empty | `ListSkeleton`; "Something went wrong loading your reports. Please try again."; "You haven't reported any data issues yet. You can report one from any coin's page." |
| Admin: nothing matches ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-admin-empty-phone)) | A dashed `neutral-500` panel: under Open with no category, "No open reports" and "When a collector reports a data issue, it shows up here, grouped by coin."; otherwise "No reports match these filters." The notice and summary line are hidden. |
| Admin: loading, error, not an admin | `ListSkeleton`; the existing `admin.errorLoading`; on 403 the existing `admin.forbidden` and no filters, as on Submissions. |
| Admin: one coin, one report | "1 coin · 1 report"; the pill "1 open". |
| Dark ([artboard](https://claude.ai/artifact/XoTXV3rr78VU2tYCcPkQTx#artboard-A-state-dark-phone)) | Tokens only, no new colours. |

**Accessibility.** The drawer is a dialog labelled by its title. The category group is a `fieldset` with the legend "What looks wrong?", real radio inputs, and the current value inside each label (so it is read with it). The correct-value field is tied to its radio's row and receives focus only by Tab. Errors use `aria-invalid` and `aria-describedby` and are announced; the alerts are `role="alert"`; the sent view is announced through its heading taking focus. Every target is at least 44px. The flag icon is decorative. Both drawer sides move focus into the drawer on open (to the first radio), trap Tab while open, and return focus on close.

## Components

Reused: `components/ui/sheet.tsx` (both sides), `ui/confirm-dialog.tsx`, `ui/list-skeleton.tsx`, `ui/server-waking-notice.tsx` with `useSlowLoading`, `components/admin/admin-source-filter.tsx` (as the pattern for the status chips; generalise it or copy its keyboard handling), `layout/settings-tabs.tsx` (as the pattern for the two tab rows), `lib/api-client.ts` `fieldErrorsFrom`.

Changed:
- `components/ui/sheet.tsx`: the right side gains a pinned `footer` and the bottom side's focus handling (move in, trap, return). Existing right-side uses must keep working.
- `components/catalog/coin-detail-view.tsx`: the link under Specifications, the card, the drawer.
- `components/catalog/coin-plate.tsx`: "Report a photo issue" in the caption, calling back to the page.
- `app/catalog/mine/page.tsx`: tabs.
- `app/admin/submissions/page.tsx`: heading "Admin" and tabs.
- `lib/analytics.ts`: `data_report_sent`.

New: the report drawer (one body shared by both sides), the sent view, the already-reported view, the coin page card, `app/catalog/mine/reports/page.tsx`, `app/admin/reports/page.tsx` with its coin card and report row, hooks for creating, listing (mine, admin) and resolving reports, the shared category list and R3 value formatter in `packages/shared`.

Nothing becomes unused.

## API

- **Migration:** a new table `DataReport`: `id` (uuid), `coinId` (FK, cascade), `userId` (FK, cascade), `category` (enum of R2's keys), `suggestedValue` (text, null), `shownValue` (text, null), `sourceUrl` (text, null), `note` (text, null), `status` (enum `open|fixed|wont_fix|duplicate`, default `open`), `reply` (text, null), `createdAt`, `resolvedAt` (null), `resolvedById` (FK to User, set null, null). Indexes: unique `(userId, coinId, category) WHERE status = 'open'`, `(status, createdAt)`, `(coinId)`. Additive only.
- **`POST /catalog/:id/reports`** (signed in): body `{ category, suggestedValue?, sourceUrl?, note? }`, validated by R4, R6 and R7 (the suggested value against the category's rule; a value for a category without a field is a 400). 404 when the coin doesn't exist or isn't approved; 409 under R9; 429 under R12. Stores `shownValue` (R5). Returns 201 with the reporter's view of the report.
- **`GET /reports/mine?coinId=`** (signed in): the caller's reports, newest first, each with its category, suggested and shown values, link, note, status, reply, `createdAt`, `resolvedAt`, and the coin's id and name fields (`getCoinName` input). With `coinId`, only that coin's.
- **`GET /admin/reports?status=&category=`** (admin, `RolesGuard`): R21–R24. Returns `{ openCount, total, truncated, groups: [{ coin: { id, name fields, current values for R23, photo kinds, userSubmitted }, reports: [{ id, category, suggestedValue, shownValue, sourceUrl, note, status, reply, createdAt, resolvedAt, reporterEmail }] }] }`.
- **`GET /admin/reports/open-count`** (admin): `{ open }`, the number of open reports; used by the Submissions page's tab pill.
- **`PATCH /admin/reports/:id`** (admin): body `{ status, reply? }`. `fixed`, `wont_fix` or `duplicate` set `resolvedAt` and `resolvedById` and store the reply; `open` clears all three (Reopen). Resolving an already resolved report is a 409; reopening an open one is a 409. Reopening while the reporter has another open report on the same coin and category is a 409.
- Catalog reads keep using `CATALOG_COIN_SELECT`; the admin read computes `userSubmitted` without returning the submitter's id.

## Copy

New keys in a new area file pair `locales/en/reports.ts` and `locales/es/reports.ts` (prefixes `report.`, `myReports.`, `adminReports.`, added to `AREA_PREFIXES`), plus the changes listed after the table.

| Key | English | Spanish |
|---|---|---|
| `report.link` | Report a data issue | Informar de un error en los datos |
| `report.photoLink` | Report a photo issue | Informar de un error en la foto |
| `report.title` | Report a data issue | Informar de un error en los datos |
| `report.question` | What looks wrong? | ¿Qué parece incorrecto? |
| `report.category.photo` | Wrong photo or wrong side | Foto equivocada o cara equivocada |
| `report.category.photo_licence` | Photo licence or attribution | Licencia o atribución de la foto |
| `report.category.mintage` | Mintage | Tirada |
| `report.category.key_date` | Key-date flag | Marca de fecha clave |
| `report.category.year` | Year | Año |
| `report.category.mint_mark` | Mint mark or variety | Marca de ceca o variedad |
| `report.category.specs` | Specs | Especificaciones |
| `report.category.specsLong` | Specs (diameter, weight, thickness, material) | Especificaciones (diámetro, peso, grosor, material) |
| `report.category.duplicate` | Duplicate of another coin | Duplicado de otra moneda |
| `report.category.other` | Something else | Otra cosa |
| `report.now` | now {value} | ahora {value} |
| `report.notRecorded` | not recorded | sin registrar |
| `report.none` | none | ninguna |
| `report.yes` | Yes | Sí |
| `report.no` | No | No |
| `report.alreadyReported` | (already reported) | (ya informado) |
| `report.field.mintage` | Correct mintage (optional) | Tirada correcta (opcional) |
| `report.field.year` | Correct year (optional) | Año correcto (opcional) |
| `report.field.keyDate` | Should it be a key date? (optional) | ¿Debería ser fecha clave? (opcional) |
| `report.field.mintMark` | Correct mint mark or variety (optional) | Marca de ceca o variedad correcta (opcional) |
| `report.field.specs` | Correct values (optional) | Valores correctos (opcional) |
| `report.field.specsPlaceholder` | for example 19.00 mm, 3.11 g | por ejemplo 19,00 mm, 3,11 g |
| `report.field.duplicate` | Link to the other coin (optional) | Enlace a la otra moneda (opcional) |
| `report.source` | Source link (optional) | Enlace a la fuente (opcional) |
| `report.note` | Anything else we should know? (optional) | ¿Algo más que debamos saber? (opcional) |
| `report.counter` | {n} / {max} | {n} / {max} |
| `report.private` | Only you and the catalog editors see this. | Solo tú y los editores del catálogo veis esto. |
| `report.notInstant` | A report doesn't change the coin straight away: an editor checks it first. | Un informe no cambia la moneda al momento: primero lo revisa un editor. |
| `report.send` | Send report | Enviar informe |
| `report.sending` | Sending… | Enviando… |
| `report.tryAgain` | Try again | Intentar de nuevo |
| `report.errorCategory` | Choose what looks wrong. | Elige qué parece incorrecto. |
| `report.errorMintage` | Enter a whole number, for example 484,000. | Escribe un número entero, por ejemplo 484.000. |
| `report.errorYear` | Enter a year from 1700 to {max}. | Escribe un año entre 1700 y {max}. |
| `report.errorTextTooLong` | Shorten this to {max} characters. | Acórtalo a {max} caracteres. |
| `report.errorLink` | Enter a full link starting with https:// or http://. | Escribe un enlace completo que empiece por https:// o http://. |
| `report.errorNoteRequired` | Tell us what's wrong. | Cuéntanos qué está mal. |
| `report.errorNoteTooLong` | The text is too long. Shorten it to 1,000 characters. | El texto es demasiado largo. Acórtalo a 1000 caracteres. |
| `report.failed` | Couldn't send your report. Everything you wrote is still here. Check your connection and try again. | No se pudo enviar tu informe. Todo lo que escribiste sigue aquí. Revisa tu conexión e inténtalo de nuevo. |
| `report.limited` | Too many reports from this connection in the last hour. Your report is still here: send it again later. | Demasiados informes desde esta conexión en la última hora. Tu informe sigue aquí: envíalo más tarde. |
| `report.sentTitle` | Thanks, your report is in | Gracias, hemos recibido tu informe |
| `report.sentBody` | An editor checks it against the sources. You'll see what happened to it under My submissions › Reports, and on this page. | Un editor lo comprueba con las fuentes. Verás qué pasó con él en Mis envíos › Informes y en esta página. |
| `report.youSuggested` | You suggested {value} | Sugeriste {value} |
| `report.done` | Done | Listo |
| `report.seeReports` | See your reports | Ver tus informes |
| `report.existingBody` | You already reported this coin. Editors read every report, so there's no need to send it again. | Ya informaste de esta moneda. Los editores leen todos los informes, así que no hace falta enviarlo otra vez. |
| `report.sentOn` | Sent {date} | Enviado el {date} |
| `report.another` | Report a different problem | Informar de otro problema |
| `report.discardTitle` | Discard your report? | ¿Descartar tu informe? |
| `report.discard` | Discard | Descartar |
| `report.keepEditing` | Keep editing | Seguir editando |
| `report.cardLabel` | Your reports on this coin | Tus informes sobre esta moneda |
| `report.cardItem` | Your report: {category} | Tu informe: {category} |
| `report.cardFixedHint` | The page shows the new value once the catalog is updated. | La página muestra el valor nuevo cuando se actualiza el catálogo. |
| `report.seeAll` | See all your reports | Ver todos tus informes |
| `report.status.open` | Open | Abierto |
| `report.status.fixed` | Fixed | Corregido |
| `report.status.wont_fix` | Won't fix | No se corregirá |
| `report.status.duplicate` | Duplicate | Duplicado |
| `myReports.tabCoins` | Coins | Monedas |
| `myReports.tabReports` | Reports | Informes |
| `myReports.line` | {category} · {date} | {category} · {date} |
| `myReports.lineSuggested` | {category} · You suggested {value} · {date} | {category} · Sugeriste {value} · {date} |
| `myReports.editor` | Editor: | Editor: |
| `myReports.empty` | You haven't reported any data issues yet. You can report one from any coin's page. | Todavía no has informado de ningún error en los datos. Puedes hacerlo desde la página de cualquier moneda. |
| `myReports.errorLoading` | Something went wrong loading your reports. Please try again. | Algo salió mal al cargar tus informes. Inténtalo de nuevo. |
| `adminReports.title` | Admin | Administración |
| `adminReports.tabSubmissions` | Submissions | Envíos |
| `adminReports.tabReports` | Reports | Informes |
| `adminReports.openPill` | {n} open | {n} abiertos |
| `adminReports.status` | Status | Estado |
| `adminReports.filterAll` | All | Todos |
| `adminReports.category` | Category | Categoría |
| `adminReports.allCategories` | All categories | Todas las categorías |
| `adminReports.notice` | Reports never change the catalog. To fix one, correct the coin in its fixture file (and its saved source), run the import, then mark the report Fixed. The reporter sees "Fixed" with your reply; the page shows the new value after the import. | Los informes nunca cambian el catálogo. Para corregir uno, corrige la moneda en su archivo de fixtures (y su fuente guardada), ejecuta la importación y marca el informe como corregido. Quien informó ve «Corregido» con tu respuesta; la página muestra el valor nuevo tras la importación. |
| `adminReports.summary` | {coins} coins · {reports} reports · oldest first | {coins} monedas · {reports} informes · los más antiguos primero |
| `adminReports.summaryOne` | 1 coin · 1 report · oldest first | 1 moneda · 1 informe · los más antiguos primero |
| `adminReports.truncated` | · showing the oldest 200 | · se muestran los 200 más antiguos |
| `adminReports.countOpen` | {n} open | {n} abiertos |
| `adminReports.countOther` | {n} reports | {n} informes |
| `adminReports.countOne` | 1 report | 1 informe |
| `adminReports.fromFixtures` | From fixtures | De fixtures |
| `adminReports.userSubmitted` | User-submitted | Enviada por un usuario |
| `adminReports.userSubmittedNote` | This coin came from a user submission. If no fixture file has it, the import can't correct it: add it to a fixture (the next import then updates it), or close the report with a reply. | Esta moneda llegó como envío de un usuario. Si ningún archivo de fixtures la tiene, la importación no puede corregirla: añádela a un fixture (la siguiente importación la actualizará) o cierra el informe con una respuesta. |
| `adminReports.openCoin` | Open coin page | Abrir la página de la moneda |
| `adminReports.photos` | Photos: {kinds} | Fotos: {kinds} |
| `adminReports.photosNone` | No photos | Sin fotos |
| `adminReports.markFixed` | Mark fixed | Marcar corregido |
| `adminReports.markWontFix` | Won't fix | No se corregirá |
| `adminReports.markDuplicate` | Duplicate | Duplicado |
| `adminReports.confirmFixed` | Mark fixed | Marcar corregido |
| `adminReports.confirmWontFix` | Mark won't fix | Marcar «no se corregirá» |
| `adminReports.confirmDuplicate` | Mark duplicate | Marcar duplicado |
| `adminReports.reopen` | Reopen | Reabrir |
| `adminReports.replyLabel` | Reply to the reporter (optional) | Respuesta para quien informó (opcional) |
| `adminReports.fixedHint` | Fixed in fixtures, live after the next import. | Corregido en fixtures; visible tras la próxima importación. |
| `adminReports.emptyOpenTitle` | No open reports | No hay informes abiertos |
| `adminReports.emptyOpenBody` | When a collector reports a data issue, it shows up here, grouped by coin. | Cuando alguien informa de un error en los datos, aparece aquí, agrupado por moneda. |
| `adminReports.emptyFiltered` | No reports match these filters. | Ningún informe coincide con estos filtros. |
| `adminReports.liveFixed` | Report marked fixed. | Informe marcado como corregido. |
| `adminReports.liveWontFix` | Report marked won't fix. | Informe marcado como «no se corregirá». |
| `adminReports.liveDuplicate` | Report marked duplicate. | Informe marcado como duplicado. |
| `adminReports.liveReopened` | Report reopened. | Informe reabierto. |

Changed strings:

| Key | English | Spanish |
|---|---|---|
| `admin.submissionsTitle` | Admin | Administración |
| `privacy.storedBody` (append) | … and the private notes you save for them. If you report a data issue on a coin, we keep the report (its category, your note, any link and suggested value) with your account; only you and the catalog editors see it, and it is deleted with your account. Nothing else. | … y las notas privadas que guardas para ellas. Si informas de un error en los datos de una moneda, guardamos el informe (su categoría, tu nota, el enlace y el valor sugerido) con tu cuenta; solo tú y los editores del catálogo lo veis, y se borra con tu cuenta. Nada más. |
| `settings.deleteAccountWhatIsDeleted` | This permanently deletes your sets, your collection, your feedback and your data reports. | Esto elimina de forma permanente tus colecciones, tus monedas registradas, tus comentarios y tus informes de datos. |
| `privacy.analyticsBody` (the list of actions) | … catalog searches that find nothing, and sending a data report, with its category only) … | … búsquedas en el catálogo sin resultados, y el envío de un informe de datos, solo con su categoría) … |

`settings.deleteAccountWhatIsDeleted` lives in `account.ts`. Reused: `common.cancel`, `common.close`, `common.serverWaking`, `admin.errorLoading`, `admin.forbidden`, `admin.errorConflict`, `mySubmissions.title`.

## Out of scope

- Reports on curated checklists ("missing a coin", "has a wrong one"). A follow-up; the table can gain a nullable checklist id then.
- Any in-app edit of catalog data, including user-submitted coins in no fixture file (R24's reply is the answer for now).
- Returning to the coin page after signing in from the link (the login page has no return path today).
- Email or in-app notifications, unread marks, and telling a reporter that others reported the same coin.
- Attachments or photo uploads with a report (the scope firewall forbids upload paths).
- Bulk resolving in the admin queue, and linking a Duplicate to the report it repeats.
- Reading Feedback in the admin area.

## Handoff for `/run-dev`

Render review must see:

| Route | State | Look for |
|---|---|---|
| `/catalog/[coinId]` (approved coin), desktop, signed in | Drawer open, "Mintage" chosen | Right-side drawer 480px, pinned footer, "now …" values, the correct-value field under the chosen row; page behind dimmed. |
| `/catalog/[coinId]`, 375px, signed in | Sheet open | Bottom sheet, no horizontal scroll, Send pinned. |
| `/catalog/[coinId]`, signed out | Default | "Report a data issue" under Specifications, "Report a photo issue" in the caption; nothing new in the server HTML's metadata or JSON-LD. |
| `/catalog/[coinId]`, signed in with an open report | Drawer open | The already-reported view, not a blank form. |
| `/catalog/[coinId]`, signed in with a fixed report | Default | "Your reports on this coin" card with the reply. |
| `/catalog/[coinId]`, 375px, Spanish | Drawer with errors | Wrapped labels, error messages, nothing cut. |
| `/catalog/mine/reports` | Several statuses; empty | Tabs, pills, "Editor:" replies; the empty text. |
| `/admin/reports` (admin) | Open, several coins; empty | Tabs with the open pill, chips, category select, notice, coin cards with current values, a user-submitted coin's note, an open reply form. |
| `/admin/reports`, 375px | Open | Chips scroll, buttons ≥44px, nothing overflows. |
| `/admin/submissions` | Default | The new heading and tabs; the list unchanged. |
| Any of the above, dark | | Tokens only. |

The Architect must not decide differently on: R1 (no catalog writes), R9 (one open report per coin and category, 409), R10 (no counts to reporters), R12 (feedback's throttle), R16 (category-only event), R27 (privacy), and the right-side `Sheet` as the desktop drawer rather than a new dialog.

## PRD and system design changes needed

**PRD (`docs/prd_v2.md`), Functional, under "Catalog contribution":**

> 19b. A logged-in user can report a data issue on an approved catalog coin: one category (photo, photo licence, mintage, key-date flag, year, mint mark or variety, specs, duplicate, other), an optional suggested value where the category has one, an optional source link and an optional note, at most 5 reports an hour. Reports are private to their reporter and admins, never change the catalog, and are reviewed by an admin, who marks each one fixed, won't fix or duplicate with an optional reply that the reporter sees under My submissions and on the coin page. Fixes are made in the fixture files and reach the catalog through the offline import.

Also in the PRD: a line under Risks & Open Questions that user-submitted coins in no fixture file can't be fixed through reports yet, and that checklist reports are a follow-up.

**System design (`docs/system-design_v2.md`):**

- §3 API Contracts: `POST /catalog/:id/reports`, `GET /reports/mine`, `GET /admin/reports`, `PATCH /admin/reports/:id` as in API above; §3.1 routes `/catalog/mine/reports` and `/admin/reports`.
- §4.1 Data model: the `DataReport` table, its enums and indexes, cascade on coin and user.
- §4.7 Catalog contribution & review: a "Data reports" subsection: reports never write the catalog; the admin fixes the fixture and its saved source, runs the import, then marks the report fixed; user-submitted coins in no fixture file are closed with a reply.
- The analytics event list: `data_report_sent { category }`.

## Open questions

None.
