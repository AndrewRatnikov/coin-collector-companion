# Import own coins backlog: keep the coins the catalog doesn't have

Planned 2026-12-10. Source: chat 2026-12-10 on Numista users (and anyone else) importing a collection whose coins are mostly outside the catalog. Part of growth backlog Step 7 (7.3, plus a new "add as my own coins" item). Design brief to follow in `docs/design/`.

## Why

- A collector who imports a file today gets matched rows (imported), ambiguous rows (resolved by picking a coin), and unmatched or invalid rows that are only shown with a reason and then dropped. A Numista user collecting world coins may see "180 matched, 1,020 unmatched" and nothing to do about it.
- The coin submission flow (PRD Requirement 19, system-design §4.7) already does what these rows need: a submitted coin is `pending`, private to the submitter, usable in their collection and sets, and reviewed before it becomes public. It is built for one coin at a time from a form: `POST /catalog` is throttled to 20 per hour, and the import matcher ignores pending coins, even the caller's own (ADR 2026-10-05).
- The misses also show which series to add next. Nobody records them today.

## Decisions

1. **Unmatched rows can become the user's own coins.** On the import preview the user picks unmatched rows and confirms. Each becomes a `pending` coin submitted by the user and is marked owned, in the same confirm transaction as the matched rows. Only `unmatched` rows qualify; `invalid` rows (year or country missing) and unresolved `ambiguous` rows do not.
2. **Identity facts only.** A submitted coin stores country, denomination, year, mint mark and variety, plus a generated name `"<country> <denomination>"` (the pattern of the Ukrainian catalog names). Never a title, description, catalogue number, price or image from the file. This keeps third-party catalogue data (Numista's included) out of our database beyond the facts in the user's own file.
3. **Fix spellings once per group.** Unmatched rows are grouped by their raw country and denomination cells. The user sets the country and denomination once per group: from the catalog's existing values (`GET /catalog/facets`) or, when none fits, typed as new. Year, mint mark and variety come from each row and can be edited per row. This prevents "Frankreich", "France" and "French Republic" becoming three versions of one coin.
4. **The importer matches the caller's own pending coins.** The matcher's snapshot becomes approved coins plus pending coins with `submittedByUserId = caller`. A row that matches one is `matched` and shows as "Your submission, waiting for review". Re-importing the same file never offers those rows again. This supersedes ADR 2026-10-05's "pending submissions are not matchable, not even the user's own" (record a new ADR).
5. **Another user's pending or rejected coin is not matched.** Submitting a row whose natural key already belongs to another user's pending or rejected coin (the case-insensitive check `POST /catalog` already uses) is skipped with reason `already_submitted`. The row stays in the unmatched download. Same visibility rule as set sync (backlog_set-sync.md decision 7). If the key belongs to an approved coin (the matcher missed it, or it was approved meanwhile), the server just marks that coin owned.
6. **Caps.** At most 200 submissions per confirm (`IMPORT_MAX_SUBMISSIONS`), and at most 1,000 pending coins per user in total (`MAX_PENDING_PER_USER`, 400 `IMPORT_TOO_MANY_PENDING`). Both are constants in `packages/shared`, so the web shows the limit before the request fails.
7. **Import submissions don't need review to be useful.** They stay private and work for their owner while pending. Approval means "promoted to the public catalog", done by series when the catalog covers it. A new `Coin.submissionSource` (`form` | `import`, default `form`) separates them: `/admin/submissions` shows form submissions by default, with a filter for import ones, and an admin can approve all pending import coins of one country and denomination at once. When the catalog import later meets such a coin as a conflict (ADR 2026-11-26), approving it lets the next import fill in the official data on the same row, so the user's ownership stays.
8. **Unmatched rows can be downloaded.** A CSV of every row not imported or submitted (unmatched, invalid, unresolved ambiguous, skipped), with the original cells plus a Reason column, in the same CSV conventions as the want list (BOM, `csvCell`).
9. **Misses are counted, anonymously.** One analytics event per confirm, `collection_import_confirmed`, with counts only: `matched`, `submitted`, `unmatched`, `skipped`, and the top 10 resolved countries among submitted rows (`countries: string[]`). No row data, no free text beyond the chosen country names. Follows ADR 2026-11-20 (closed event union, no identification).
10. **PRD first.** Add Requirement 19a to `docs/prd_v2.md`: "When importing a collection, a logged-in user can add rows that match no catalog coin as their own submitted coins. They stay pending and private to that user until an admin approves them, and they count as owned at once. Only the coin's identity facts are stored." Update system-design §3 (confirm contract) and §4.7.

---

## Phase 0: Design

- [x] 0.1 Design brief [`docs/design/2026-12-10_import-own-coins.md`](design/2026-12-10_import-own-coins.md) (chosen option, states, copy EN/ES), from a canvas with two or three options. Covers: the unmatched section of the import preview, the group fix-up, selection, the cap, the confirm summary, the unmatched download, and the admin filter and group approve.

## Phase 1: API

- [ ] 1.1 PRD Requirement 19a, system-design §3 and §4.7 (decision 10).
- [ ] 1.2 Schema: `enum SubmissionSource { form import }`, `Coin.submissionSource SubmissionSource @default(form)`. Additive migration via `prisma migrate diff` (non-interactive path in CLAUDE.md); existing rows become `form`. Never exposed on `CATALOG_COIN_SELECT`; added to `SUBMITTED_COIN_SELECT` and the admin selects.
- [ ] 1.3 `packages/shared`: `IMPORT_MAX_SUBMISSIONS`, `MAX_PENDING_PER_USER`, `ImportConfirmSubmission` (`{ line, country, denomination, year, mintMark, variety, grade? }`), `submissions?: ImportConfirmSubmission[]` on `ImportConfirmRequest`, and on `ImportConfirmResponse` `submitted: number`, `ownedExisting: number`, `skipped: { line, reason: 'already_submitted' }[]`. Preview rows get `parsed: { country, countryRaw, denomination, denominationRaw, year, mintMark, variety } | null` for unmatched rows, where `country`/`denomination` are the catalog spelling when the aliases recognise them, else null. Matched rows get `coin.status` so the web can show "Your submission".
- [ ] 1.4 Matcher snapshot: approved coins plus the caller's own pending coins, still through `CATALOG_COIN_SELECT` plus `status`. Rejected coins never match. The matcher stays pure (no Nest, Prisma or HTTP imports).
- [ ] 1.5 `ConfirmImportDto.submissions`: optional, max `IMPORT_MAX_SUBMISSIONS`, each validated like `CreateCoinDto` (same year range, same mint-mark/variety normalisation, non-empty country, denomination). Duplicate natural keys inside one request collapse to one (first line wins). A `grade` on a submission must be one of `COIN_GRADES`.
- [ ] 1.6 Confirm service, one `$transaction`: count the caller's pending coins and reject with 400 `IMPORT_TOO_MANY_PENDING` before any write if the new ones would pass the cap; for each submission, look up the natural key across all statuses (case-insensitive country and denomination, as `POST /catalog`): approved or own pending → use that coin; another user's pending or rejected → `skipped` with `already_submitted`; none → create `status: pending`, `submittedByUserId`, `submittedAt`, `submissionSource: import`, generated name. Then the existing `createMany({ skipDuplicates: true })` on ownership for matched and submitted coins together, and the existing grade updates. A request without `submissions` makes exactly today's database calls (backward compatible; deploy API first, as in ADR 2026-11-04). The response never contains another user's id.
- [ ] 1.7 Admin: `GET /admin/coins` gets `source=form|import|all` (default `form`), and each pending item carries `submissionSource`. New `POST /admin/coins/approve-group` `{ country, denomination }` approves every pending `import` coin with that country and denomination (exact match), returns the count. Grouped counts for the filter: `GET /admin/coins/import-groups` → `{ country, denomination, count }[]`, pending import coins only. `@Roles('admin')` on all three.
- [ ] 1.8 Tests. Unit: matcher matches own pending, not other users' pending, never rejected; confirm creates pending coins with the right fields and generated name and no other data; dedupes within a request; approved key → owned, no new coin; other user's pending → skipped; cap rejects before any write; request without `submissions` unchanged; DTO validation. e2e: preview → confirm with submissions → second preview shows those rows matched as own submissions; a second user's same row is skipped; admin group approve flips them and they appear in `GET /catalog`.
- [ ] 1.9 ADRs: own pending coins are matchable (supersedes part of 2026-10-05); confirm takes submissions, identity facts only; submission source and group approval.

## Phase 2: Web

- [ ] 2.1 Import preview, unmatched section, as the design brief says: rows grouped by raw country and denomination, a per-group country and denomination choice (existing values from `GET /catalog/facets`, or new), per-row year, mint mark and variety, a checkbox per row and per group, and a running "N of 200 selected" count. Prefill from `parsed`.
- [ ] 2.2 Confirm sends `submissions` with the matched `coinIds` and grades. The done screen shows imported, added as your coins, already owned, and skipped counts, with a link to "My submissions".
- [ ] 2.3 Matched rows that are the user's own pending coins show "Your submission, waiting for review".
- [ ] 2.4 "Download rows not imported" CSV (decision 8), available on the preview and on the done screen.
- [ ] 2.5 `collection_import_confirmed` analytics event (decision 9) in the closed union in `lib/analytics.ts`.
- [ ] 2.6 "My submissions" shows "From import" next to coins with `submissionSource: import`.
- [ ] 2.7 `/admin/submissions`: source filter (Form default, Import, All), the import groups list with counts and an "Approve all" action per group, with a confirm step that names the count.
- [ ] 2.8 i18n: keys in the `collection`, `catalog` and admin area files, `en/` and `es/` together (plural forms for counts). New prefixes into `AREA_PREFIXES` if any.
- [ ] 2.9 Tests: component tests for grouping, group fix-up applying to every row in the group, selection cap, payload built from the edits, done-screen counts, CSV content, admin filter and group approve.

## Phase 3: Ship

- [ ] 3.1 CI green (lint, typecheck, builds, unit, migrations, e2e).
- [ ] 3.2 Manual pass on production (pending manual pass; no live-DB access in automated runs): with a throwaway account, import a CSV with some catalog coins and some foreign coins, fix one group's country, submit five rows, confirm they are owned and listed in My submissions, re-import the same file and confirm those rows show as your submissions. With a second throwaway account, import the same file and confirm the five are skipped. Approve one group as admin, confirm it appears in the catalog and the first account still owns it. Delete both accounts.
- [ ] 3.3 `docs/history.md` entry; CLAUDE.md "Built" list; tick growth 7.3 and add the new item to Step 7.

## Not doing

- Reading `.xlsx` or a Numista column preset (growth 7.1, 7.2): needs a real Numista export file first.
- Copying names, descriptions, catalogue numbers, prices or images from the file.
- Matching or showing other users' pending coins.
- Adding pending coins through the set editor's "Add coins" picker (still approved-only); recovery stays through the coin page, as for form submissions. Revisit if users ask.
- Merging two pending coins that are the same coin under different spellings.
- Emailing users when their coins are approved.
