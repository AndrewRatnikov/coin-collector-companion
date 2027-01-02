# Architecture Decision Records

Architecture Decision Records for Coin Collector Companion: one file per decision, named `YYYY-MM-DD-slug.md` after the date it was made.

The nine ADRs below were **backfilled on 2026-10-11** from the AI Orchestrator's run records for runs whose plans never reached `docs/runs/` (which stops at `run_20260804_165504`). Each was checked against the code on `main` at `e5334ca`.

Several of them **supersede positions in [`docs/system-design_v2.md`](../system-design_v2.md)**, which predates them and has not been updated:

| System design says | Now | ADR |
|---|---|---|
| No rate limiting anywhere (§5, §7) | Per-client-IP limits behind Render, with an explicit proxy hop count | [2026-10-01](2026-10-01-rate-limiting-per-client-ip-behind-render.md) |
| JWT check is signature-only (§4.2) | Every authenticated request checks that the user still exists | [2026-10-01](2026-10-01-jwt-validation-checks-the-user-exists.md) |
| Review is a manual database edit, no admin role (§4.7, §6) | In-app admin role, checked from the database per request | [2026-10-02](2026-10-02-in-app-admin-role.md), [2026-10-02](2026-10-02-submission-review-rules.md) |

| Date | Decision | Status |
|---|---|---|
| [2026-07-26](2026-07-26-dependency-free-i18n.md) | The web app uses a dependency-free i18n layer with compile-time key parity | Accepted; the locale-choice clause (first render always `en`) is superseded by [2026-11-16-locale-cookie-read-in-root-layout](2026-11-16-locale-cookie-read-in-root-layout.md) |
| [2026-10-01](2026-10-01-account-deletion-is-a-hard-delete.md) | Account deletion is an immediate hard delete in one transaction; submitted coins stay, anonymised | Accepted |
| [2026-10-01](2026-10-01-jwt-validation-checks-the-user-exists.md) | Every authenticated request checks that the user still exists | Accepted |
| [2026-10-01](2026-10-01-missing-list-built-in-the-browser.md) | The missing-coins CSV and print view are built in the browser from the gap data | Superseded by [2026-11-19-missing-csv-in-want-list-order-with-upgrade-rows](2026-11-19-missing-csv-in-want-list-order-with-upgrade-rows.md) |
| [2026-10-01](2026-10-01-rate-limiting-per-client-ip-behind-render.md) | Rate limits are per client IP, using an explicit proxy hop count | Accepted |
| [2026-10-02](2026-10-02-in-app-admin-role.md) | Catalog submissions are reviewed in-app by an admin role that is read from the database | Accepted |
| [2026-10-02](2026-10-02-submission-review-rules.md) | Review decisions are final, rejection reasons are visible only to the submitter, and duplicate warnings are advisory | Accepted |
| [2026-10-05](2026-10-05-collection-import-preview-then-confirm.md) | Collection import is a stateless preview-then-confirm flow that only adds ownership | Superseded by [2026-12-11-import-preview-matches-own-pending-coins](2026-12-11-import-preview-matches-own-pending-coins.md) |
| [2026-10-09](2026-10-09-album-view-client-side-projection.md) | The set Album view is a client-side projection of the gap data, with the view mode kept in the URL | Superseded by 2026-10-17 |
| [2026-10-13](2026-10-13-new-set-created-in-one-request.md) | Creating a set is one request; coins are picked afterwards in the set editor | Accepted |
| [2026-10-13](2026-10-13-set-list-endpoints-return-flat-coin-count.md) | Set list endpoints return a flat coinCount from Prisma _count | Accepted |
| [2026-10-16](2026-10-16-security-floors-enforced-by-lockfile-test.md) | Security version floors are enforced by a unit test that parses pnpm-lock.yaml | Accepted |
| [2026-10-17](2026-10-17-coin-name-from-one-shared-function.md) | Coin names are built by one shared function, `getCoinName`, returning eyebrow, title and subtitle | Accepted |
| [2026-10-17](2026-10-17-optimistic-ownership-toggle.md) | Ownership toggles are optimistic through the existing `useSetOwnership` mutation, with snapshot rollback | Accepted |
| [2026-10-17](2026-10-17-bulk-ownership-endpoint.md) | Bulk ownership changes go through one idempotent `PATCH /collection` request and a hook that shares the single-coin cache patching | Accepted |
| [2026-10-17](2026-10-17-set-page-album-default-year-groups.md) | The set page defaults to Album and shows both views as year groups, replacing the country/mint-mark album pages | Accepted |
| [2026-10-18](2026-10-18-user-set-list-returns-progress-per-set.md) | GET /sets returns a new UserSetListItem with ownedCount, totalCount and firstMissing, and UserSetSummary stays unchanged | Accepted |
| [2026-10-18](2026-10-18-sets-summary-endpoint-computes-suggestion-server-side.md) | GET /sets/summary returns the unique missing count, collection size and suggested checklist in one server-computed response | Accepted |
| [2026-10-18](2026-10-18-add-coins-sheet-membership-and-count-on-client.md) | The Add coins sheet derives set membership, ownership, hiding and the results count on the client, with no API change | Accepted |
| [2026-10-19](2026-10-19-collection-filtered-and-grouped-on-client.md) | The Collection page filters, counts and groups one unfiltered GET /collection on the client | Accepted |
| [2026-10-19](2026-10-19-removed-coins-stay-visible-via-page-local-list.md) | An un-owned coin stays on the Collection page as "Removed" through a page-local, display-only list | Accepted |
| [2026-10-19](2026-10-19-catalog-badges-from-two-batched-queries.md) | GET /catalog adds `owned` and `inSetsCount` for signed-in callers with two batched queries keyed by the page's coin ids | Accepted |
| [2026-11-02](2026-11-02-one-optional-adjectival-grade-per-ownership-row.md) | A coin's condition is one optional adjectival grade on the ownership row, with an optional per-set minimum grade | Superseded by [2026-11-04-csv-import-confirm-sets-grades](2026-11-04-csv-import-confirm-sets-grades.md) |
| [2026-11-02](2026-11-02-grade-gap-fields-conditional-on-min-grade.md) | In the gap view, grade and minGrade are always present and nullable, while needsUpgrade and upgradeCount appear only when the set has a minGrade | Accepted |
| [2026-11-03](2026-11-03-grade-saves-use-separate-optimistic-hook.md) | Grade edits go through a separate `useSetGrade` hook that shares the cache helpers of `useSetOwnership` | Superseded by [2026-12-12-coin-details-saved-by-a-non-optimistic-hook](2026-12-12-coin-details-saved-by-a-non-optimistic-hook.md) |
| [2026-11-03](2026-11-03-min-grade-save-waits-for-gap-view-refetch.md) | Saving a set's minimum grade is not optimistic: the mutation stays pending until the gap view is refetched | Accepted |
| [2026-11-04](2026-11-04-csv-import-confirm-sets-grades.md) | CSV import confirm takes an optional grades array and overwrites grades, never clearing one | Superseded by [2026-12-11-import-confirm-creates-own-pending-coins-in-one-transaction](2026-12-11-import-confirm-creates-own-pending-coins-in-one-transaction.md) |
| [2026-11-06](2026-11-06-node-major-pinned-to-26-on-every-platform.md) | Node is pinned to major 26 on every platform: Render, CI, `engines` and `.nvmrc` | Accepted |
| [2026-11-07](2026-11-07-pnpm-overrides-for-multer-and-deepmerge-ts.md) | Two pnpm overrides lift multer to 2.5.0 and deepmerge-ts to 8.x, because their parents pin the vulnerable versions exactly | Accepted; both overrides removed: multer 2026-11-07 (Phase 6), deepmerge-ts 2026-11-08 (Phase 7) |
| [2026-11-08](2026-11-08-prisma-7-with-the-pg-driver-adapter.md) | Prisma 7 runs through the `@prisma/adapter-pg` driver adapter, with a CommonJS client generated into `apps/api/src/generated/prisma` and `prisma.config.ts` for the CLI | Accepted |
| [2026-11-08](2026-11-08-canonical-checklist-gaps-separate-endpoint.md) | Curated checklists get their own auth-only `GET /sets/canonical/:id/gaps` that reuses `GapViewResponse`, with `minGrade` always null | Accepted |
| [2026-11-09](2026-11-09-public-set-progress-reuses-owner-gaps-endpoint.md) | The public set page takes the viewer's progress from `GET /sets/:id/gaps` and ignores the owner's grade fields | Accepted |
| [2026-11-09](2026-11-09-canonical-gaps-query-under-user-sets-key.md) | The curated checklist gaps query is keyed `['user-sets', 'canonical', id, 'gaps']` | Accepted |
| [2026-11-10](2026-11-10-i18n-dictionaries-split-by-area.md) | The en and es dictionaries are split into ten per-area files per locale, with each es area typed against its en area | Accepted |
| [2026-11-10](2026-11-10-set-page-sections-are-prop-only-components.md) | Page splits move JSX into prop-only section components while the route file keeps all state, effects, data hooks and handlers | Accepted |
| [2026-11-10](2026-11-10-add-coins-focus-trap-effect-wrapped-in-a-hook.md) | The Add coins sheet's Escape and Tab keydown effect lives in a hook the sheet calls, as a narrow exception to prop-only components | Accepted |
| [2026-11-11](2026-11-11-collection-export-built-in-the-browser-round-trip-safe.md) | Collection export built in the browser, round-trip safe with the import | Superseded by [2026-12-12-collection-export-has-fourteen-columns](2026-12-12-collection-export-has-fourteen-columns.md) |
| [2026-11-15](2026-11-15-api-security-headers-helmet-defaults-no-csp-relaxation.md) | The API sends helmet's default security headers unchanged, with no CSP relaxation, including on Swagger UI | Accepted |
| [2026-11-15](2026-11-15-render-build-applies-migrations.md) | Every Render deploy applies pending migrations with `prisma migrate deploy` inside `buildCommand` | Accepted |
| [2026-11-16](2026-11-16-locale-cookie-read-in-root-layout.md) | The root layout reads the visitor's locale from a `ccc-locale` cookie, so `<html lang>` and the first render match it, and every route renders dynamically | Accepted |
| [2026-11-18](2026-11-18-combined-want-list-computed-on-the-server.md) | The combined want list is computed on the server by one GET /sets/wants in three queries, deduplicated per coin, while the per-set list stays in the browser | Accepted |
| [2026-11-19](2026-11-19-missing-csv-in-want-list-order-with-upgrade-rows.md) | The missing-coins CSV is in want-list order, appends upgrade rows, and gains Want, Grade and Target grade columns | Accepted |
| [2026-11-19](2026-11-19-one-want-list-table-component-for-every-want-list.md) | One presentational WantListTable renders every want list, grouped by country and denomination, then year | Accepted |
| [2026-11-20](2026-11-20-want-list-query-refetched-not-patched.md) | The combined want list query is keyed `['user-sets', 'wants']` and is refetched, never optimistically patched | Accepted |
| [2026-11-20](2026-11-20-want-list-csv-adds-sets-column.md) | The want-list CSV is the per-set CSV's eleven columns plus a final `Sets` column, in server order | Accepted |
| [2026-11-20](2026-11-20-posthog-cookieless-analytics.md) | Product analytics is PostHog Cloud in cookieless mode, never identifying users, behind a same-origin /relay proxy | Accepted |
| [2026-11-21](2026-11-21-custom-domain-makes-web-and-api-same-site.md) | Web and API move under one registrable domain, so the SameSite=Lax refresh cookie is same-site and works unchanged | Accepted |
| [2026-11-21](2026-11-21-denominations-ordered-by-face-value-parsed-from-the-string.md) | Denominations sort by face value in the main unit, parsed from the string with a fixed word table | Accepted |
| [2026-11-21](2026-11-21-catalog-import-diffs-per-file-and-writes-one-transaction.md) | The catalog import diffs each fixture file against the database in memory and writes only the difference in one transaction | Accepted. [2026-11-26-catalog-import-leaves-non-approved-coins-alone-as-conflicts](2026-11-26-catalog-import-leaves-non-approved-coins-alone-as-conflicts.md) amends it: a non-approved coin on a fixture key is a conflict the import never writes, the log line adds a conflicts count, and the run exits 1 when it finds one |
| [2026-11-21](2026-11-21-fixture-generator-reads-wikipedia-wikitext-tables.md) | The fixture generator parses the article's wikitext with a built-in table reader, not rendered HTML with a parser library | Accepted |
| [2026-11-21](2026-11-21-generated-varieties-only-where-rows-need-telling-apart.md) | Generated fixtures give a row a variety only where it is needed to tell rows apart, and leftover duplicate keys are flagged, never merged | Accepted |
| [2026-11-21](2026-11-21-unmarked-branch-mint-strikes-summed-into-one-coin.md) | Unmarked branch-mint business strikes are one no-mark coin per year, with the source figures summed and listed in the fixture | Accepted |
| [2026-11-21](2026-11-21-post-1989-design-check-gates-images-not-catalog-rows.md) | The per-design check for US designs from March 1989 onward gates images only; catalog rows for those designs are imported without it | Accepted |
| [2026-11-21](2026-11-21-canonical-template-changes-ship-as-a-new-version-file.md) | A changed canonical template ships as a new `.vN+1.json` file, and `seed:canonical` seeds only the newest version of each template | Accepted. [2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked](2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked.md) records an exception: a template never seeded in production is corrected in place in its v1 file |
| [2026-11-22](2026-11-22-commons-images-found-by-one-category-crawl.md) | Ukrainian coin images are found by crawling Category:Coins of Ukraine once and matching file names locally | Accepted |
| [2026-11-22](2026-11-22-image-url-is-the-commons-500px-thumbnail.md) | The stored image url is Commons' 500 px thumbnail, not the original file | Accepted |
| [2026-11-22](2026-11-22-commons-image-match-is-strict-and-lists-the-rest.md) | A Commons file is written to a fixture only on a strict match; everything else is listed for a human | Superseded by [2026-12-24-commons-image-match-rejects-other-countries-and-unknown-subjects](2026-12-24-commons-image-match-rejects-other-countries-and-unknown-subjects.md) |
| [2026-11-22](2026-11-22-commons-requests-paced-and-retried-with-a-cap.md) | Commons requests are paced at 1 s and retried on 429, 5xx and network failures, with at most 4 attempts and 60 s per wait | Accepted |
| [2026-11-23](2026-11-23-empty-catalog-searches-sent-to-posthog-with-search-text.md) | Empty catalog searches are sent to PostHog as `catalog_no_results`, with the filters and a 40-character search text | Accepted |
| [2026-11-23](2026-11-23-no-results-event-fires-once-per-sent-properties-per-page-mount.md) | The `catalog_no_results` event fires once per distinct set of sent properties per page mount, never from placeholder data | Accepted |
| [2026-11-24](2026-11-24-unmarked-philadelphia-dollars-get-mint-mark-p.md) | Philadelphia coins struck without a mint mark get `mintMark` "P" in the dollar fixtures, so `mintMark` is never null | Superseded by [2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked](2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked.md) |
| [2026-11-25](2026-11-25-unmarked-nickels-dimes-quarters-get-null-mint-mark.md) | Unmarked nickels, dimes and 1932-1998 quarters get `mintMark` null, while the dollars keep "P" | Superseded by [2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked](2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked.md) (its provisional silver-dime exception; the null rule it set is restated there for every US series) |
| [2026-11-25](2026-11-25-key-dates-recorded-in-fixture-keydates-block.md) | Key dates are flagged only where a saved source names them, and recorded in a `keyDates` block in the fixture | Accepted |
| [2026-11-25](2026-11-25-morgan-and-peace-dollars-unmarked-philadelphia-null.md) | Unmarked Philadelphia Morgan and Peace dollars get `mintMark` null, although the modern dollar files use "P" | Accepted |
| [2026-11-25](2026-11-25-1921-philadelphia-dollars-told-apart-by-series-variety.md) | The 1921 Philadelphia Morgan and Peace dollars are told apart by the varieties "Morgan" and "Peace" | Accepted |
| [2026-11-26](2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked.md) | `mintMark` is what is struck on the coin, `null` when the coin carries no mark, in every US series | Accepted |
| [2026-11-26](2026-11-26-catalog-import-leaves-non-approved-coins-alone-as-conflicts.md) | The catalog import leaves a non-approved coin on a fixture key untouched and reports it as a conflict, and `seed:canonical` refuses to link one | Accepted |
| [2026-11-26](2026-11-26-manual-source-files-can-be-a-fixtures-cited-source.md) | A hand-entered manual source file under `sources/` can be a fixture's cited source, as a further `sources[]` entry and as `keyDates.source` | Accepted |
| [2026-11-26](2026-11-26-only-named-key-dates-are-flagged-scarce-dates-left-out.md) | Only the dates a source names as key dates are flagged and listed; the scarce dates the sources also list are left out | Accepted |
| [2026-11-26](2026-11-26-public-pages-server-rendered-with-cached-api-data.md) | Public pages render on the server, fetching the API over HTTP through one server-only helper with Next's data cache (1 h lists, 1 day coin pages) and a 5 s timeout | Accepted |
| [2026-11-27](2026-11-27-robots-allows-all-crawlers-including-ai-training-bots.md) | robots.txt allows every crawler, AI training bots included, with one explicit group per named bot that repeats the disallow list | Accepted; amended by [2026-12-25-public-reads-served-from-api-memory](2026-12-25-public-reads-served-from-api-memory.md) (SEO tool crawlers blocked) |
| [2026-11-27](2026-11-27-set-pages-pass-server-data-to-client-views-as-initial-data.md) | The set pages are server components that pass their data to client views as TanStack initialData, with no refetch in the browser | Accepted |
| [2026-11-27](2026-11-27-set-page-loads-map-api-outcomes-to-ok-not-found-unavailable.md) | Set page loaders map API outcomes to ok, not-found (404 and 400) or unavailable, shared per request through React cache | Accepted |
| [2026-11-27](2026-11-27-set-pages-share-one-title-format-and-repeat-the-social-image.md) | Set pages share one title format and their Open Graph and Twitter metadata repeat the static social image explicitly | Accepted |
| [2026-11-27](2026-11-27-non-approved-coin-is-a-404-and-signed-in-submitters-see-it-client-side.md) | A non-approved coin is a real 404 on every server request, and the segment's not-found view shows a signed-in submitter the client coin view | Accepted |
| [2026-11-27](2026-11-27-coin-checklists-composed-on-the-web-server-from-cached-set-endpoints.md) | The checklists that contain a coin are composed on the web server from the cached canonical list and detail endpoints, best effort | Accepted |
| [2026-11-27](2026-11-27-only-the-plain-catalog-is-indexable-other-views-noindex-follow.md) | Only the plain catalog is indexable: every other view is noindex,follow with its canonical on /catalog, and the server renders the page the URL asks for | Accepted |
| [2026-11-27](2026-11-27-catalog-server-page-is-initial-data-only-for-its-own-filters-with-one-signed-in-refetch.md) | The catalog's server page is TanStack initial data only for the server's exact filters, and a signed-in visitor refetches it once after mount | Accepted |
| [2026-11-27](2026-11-27-coin-page-title-description-social-image-and-json-ld.md) | The coin page title, description, social image and structured data follow one format: collector notation, known specs only, a Thing with PropertyValues | Accepted |
| [2026-11-29](2026-11-29-render-api-kept-warm-by-cloudflare-cron.md) | The Render API is kept warm by a Cloudflare Worker cron every 10 minutes; Neon is left to autosuspend | Accepted |
| [2026-11-29](2026-11-29-my-sets-filtered-on-client-by-status-and-name.md) | My sets filters by status and name in the browser over the list it already loads | Accepted |
| [2026-11-30](2026-11-30-list-toolbar-controls-shared-with-md-and-lg-sizes.md) | List toolbar controls are shared components with an md size for My sets and an lg size for the browse lists | Accepted |
| [2026-11-30](2026-11-30-public-sets-list-filtered-sorted-and-counted-on-the-server.md) | GET /sets/public filters, sorts and counts on the server, and returns the origin counts with every page | Accepted |
| [2026-11-30](2026-11-30-public-sets-name-order-computed-in-api-memory.md) | Public sets "Name A-Z" is ordered in the API's memory, then the page is fetched by id | Accepted |
| [2026-12-01](2026-12-01-catalog-images-hosted-in-cloudflare-r2.md) | Catalog images are re-hosted in Cloudflare R2, uploaded only by the offline import | Accepted |
| [2026-12-02](2026-12-02-google-sign-in-proves-identity-only-auto-link-verified-email.md) | Google sign-in only proves identity: verified emails auto-link, state and PKCE live in a signed cookie, and no token travels in a URL | Accepted |
| [2026-12-03](2026-12-03-coin-photo-columns-expand-now-contract-later.md) | The two-sided coins migration only adds columns; the old single-photo columns stay, hidden, until a follow-up run drops them | Accepted |
| [2026-12-03](2026-12-03-coin-photos-stored-as-flat-columns-per-side.md) | Coin photos are flat nullable columns per side, with a combined photo that counts only when no per-side photo exists | Accepted |
| [2026-12-03](2026-12-03-coin-swap-state-lives-in-a-page-level-hook.md) | Which coins are turned over is page-level state from `useCoinSwap`, passed to cards as props and never stored | Accepted |
| [2026-12-03](2026-12-03-default-side-set-by-migration-for-design-series.md) | `defaultSide` reaches production through the migration for the 12 design-series coin groups; other coins use the obverse default | Accepted |
| [2026-12-03](2026-12-03-existing-photos-classified-by-sql-function-mirroring-detectside.md) | Existing coin photos are classified into obverse or reverse by a persistent SQL function that mirrors `detectSide` | Accepted |
| [2026-12-06](2026-12-06-dark-theme-resolved-by-css-only.md) | Dark theme is a second set of token values resolved by CSS alone, on screen only | Accepted |
| [2026-12-06](2026-12-06-theme-preference-in-cookie-with-shared-provider.md) | The theme preference is a `ccc-theme` cookie read in the root layout, shared by one client provider | Accepted |
| [2026-12-07](2026-12-07-cloned-set-dismissals-recorded-in-their-own-table.md) | A cloned set's "not in this set" choices are rows in a new `UserSetDismissedCoin` table, written by dismissals and by manual removals | Accepted |
| [2026-12-07](2026-12-07-source-new-coins-computed-by-anti-join-on-every-request.md) | A cloned set's "new coins" are computed by an anti-join against its source on every request, with no stored flag or sync timestamp | Accepted |
| [2026-12-07](2026-12-07-source-updates-applied-by-a-dedicated-validated-endpoint.md) | Source updates are applied by a dedicated owner-only `PATCH /sets/:id/source-updates` that accepts only ids in the current new-coins list | Accepted |
| [2026-12-07](2026-12-07-source-updates-panel-owns-its-query-under-user-sets-key.md) | The set page's new-coins panel is a self-contained component that owns its query, keyed under `['user-sets']`, and the page only gates its mount | Accepted |
| [2026-12-11](2026-12-11-coin-submission-source-and-admin-group-approval.md) | `Coin.submissionSource` separates form from import submissions, and admins approve pending import coins by exact country and denomination | Accepted |
| [2026-12-11](2026-12-11-import-confirm-creates-own-pending-coins-in-one-transaction.md) | Import confirm takes optional `submissions` and creates pending coins and ownership in one transaction under a per-user lock | Superseded by [2026-12-12-import-confirm-writes-details-in-one-set-based-update](2026-12-12-import-confirm-writes-details-in-one-set-based-update.md) |
| [2026-12-11](2026-12-11-import-preview-matches-own-pending-coins.md) | The import preview matches approved coins plus the caller's own pending coins, and prefills `parsed` from approved coins only | Accepted |
| [2026-12-12](2026-12-12-new-set-source-list-state-lives-in-page-level-hooks.md) | The `/sets/new` step 1 list state lives in two page-level hooks called by the route component | Accepted |
| [2026-12-12](2026-12-12-sheet-gets-a-bottom-side-with-focus-handling.md) | `Sheet` gets an opt-in `bottom` side that manages focus, and the right side is unchanged | Superseded by [2026-12-15](2026-12-15-sheet-right-side-opts-in-to-focus-footer-and-wide-size.md) |
| [2026-12-12](2026-12-12-ownership-details-are-columns-on-the-ownership-row.md) | Copies, total price, currency and a private note are four columns on the existing ownership row | Accepted |
| [2026-12-12](2026-12-12-coin-details-saved-by-a-non-optimistic-hook.md) | Coin details are saved by one non-optimistic hook, `useSaveCoinDetails`, which replaces `useSetGrade` | Accepted |
| [2026-12-12](2026-12-12-removal-returns-deleted-values-and-undo-patches-them-back.md) | Removal responses return the deleted values, and Undo sends them back through the single-coin PATCH | Accepted |
| [2026-12-12](2026-12-12-collection-export-has-fourteen-columns.md) | The collection export has fourteen columns, adding Quantity, Price paid, Currency and Notes | Accepted |
| [2026-12-12](2026-12-12-import-confirm-writes-details-in-one-set-based-update.md) | Import confirm takes optional details per coin and per submission, writes them in one set-based update, and only overwrites | Accepted |
| [2026-12-15](2026-12-15-one-open-data-report-enforced-by-partial-index-in-sql.md) | The one-open-report rule is a partial unique index that lives only in the migration SQL | Accepted |
| [2026-12-15](2026-12-15-report-shown-value-stored-raw-and-language-free.md) | A report's shown value is stored raw and language-free, as text or JSON | Accepted |
| [2026-12-15](2026-12-15-admin-report-queue-caps-reports-then-groups-by-coin.md) | The admin report queue takes the 200 oldest reports, then groups them by coin | Accepted |
| [2026-12-15](2026-12-15-sheet-right-side-opts-in-to-focus-footer-and-wide-size.md) | `Sheet`'s right side can opt in to focus handling, a footer, a description and a wide size | Accepted |
| [2026-12-19](2026-12-19-stats-computed-in-browser-from-collection-and-set-memberships.md) | The stats page computes everything in the browser from the cached collection and one ids-only endpoint | Accepted |
| [2026-12-19](2026-12-19-stats-charts-are-hand-written-svg-with-pure-layout.md) | Stats charts are hand-written SVG with pure layout functions, not a chart library | Accepted |
| [2026-12-19](2026-12-19-collection-reads-link-filters-from-url-once.md) | Collection reads country and year filters from its URL once, and drops them on the first filter change | Accepted |
| [2026-12-21](2026-12-21-metals-dev-is-the-spot-price-provider.md) | metals.dev is the spot price provider | Accepted |
| [2026-12-21](2026-12-21-spot-prices-fetched-by-daily-cron-in-the-api.md) | Spot prices are fetched by a daily cron inside the API process, with a catch-up at startup | Accepted |
| [2026-12-21](2026-12-21-melt-value-computed-on-read-with-three-key-states.md) | Melt value is computed on read, and the `melt` key is absent, null or an object | Accepted |
| [2026-12-21](2026-12-21-metal-content-stored-as-float-columns-on-coin.md) | Metal content is stored as plain Float columns on Coin and returned by every catalog read | Accepted |
| [2026-12-21](2026-12-21-collection-melt-totals-from-a-separate-endpoint.md) | Collection melt totals come from GET /collection/melt, and a missing price makes a total null | Accepted |
| [2026-12-21](2026-12-21-browser-rechecks-melt-of-a-cached-coin-page.md) | The browser re-checks the melt value of a cached coin page | Accepted |
| [2026-12-23](2026-12-23-quick-add-has-its-own-endpoints.md) | Quick add searches, lists coin types and adds copies through its own endpoints, leaving `GET /catalog` and `PATCH /collection` unchanged | Superseded by [2027-01-01-catalog-and-quick-add-share-one-coin-search](2027-01-01-catalog-and-quick-add-share-one-coin-search.md) in part: the search matching rules; the separate endpoints stand |
| [2026-12-23](2026-12-23-quick-add-retry-and-undo-use-a-collection-addition-table.md) | Safe retry and exact Undo for Quick add rest on a `CollectionAddition` table keyed by a UUID the client generates | Accepted |
| [2026-12-23](2026-12-23-quick-add-search-folds-accents-in-sql.md) | Quick add search ignores case and accents with a letter map in SQL, without the `unaccent` extension | Superseded by [2027-01-01-catalog-and-quick-add-share-one-coin-search](2027-01-01-catalog-and-quick-add-share-one-coin-search.md) in part: where the search code lives and its TypeScript twin; the letter map in SQL stands |
| [2026-12-24](2026-12-24-commons-image-match-rejects-other-countries-and-unknown-subjects.md) | A Commons file is never used when it names another country, and is listed for a human when it names a subject the circulation coin doesn't have | Accepted |
| [2026-12-24](2026-12-24-commons-thumbnails-accepted-from-thumb-wikimedia-org.md) | Commons thumbnails are accepted from thumb.wikimedia.org and stored as the API returns them | Accepted |
| [2026-12-25](2026-12-25-checklist-progress-is-its-own-route.md) | Checklist progress is its own route, `GET /sets/checklist-progress`, called only by the import's Done step | Accepted |
| [2026-12-25](2026-12-25-import-source-optional-presets-ship-empty.md) | The import preview takes an optional `source` that is never rejected for its value, and per-app header presets ship empty | Accepted |
| [2026-12-25](2026-12-25-import-source-remembered-in-browser-per-account.md) | The last import source is remembered in the browser, per account id, and cleared by Log out | Accepted |
| [2026-12-25](2026-12-25-import-review-computed-in-browser.md) | The import's Review page is computed in the browser from the unchanged preview response | Accepted |
| [2026-12-25](2026-12-25-service-worker-stores-only-want-list-page-shells.md) | A hand-written service worker stores only want-list page shells, and a page it has no shell for falls back to `/offline` | Accepted |
| [2026-12-25](2026-12-25-saved-want-lists-in-localstorage-per-account.md) | Offline want-list data is kept in `localStorage`, one entry per account and list, cut down to the fields the list pages use | Accepted |
| [2026-12-25](2026-12-25-only-a-rejected-refresh-ends-the-session.md) | Only a refresh the server rejects, or a 401 that survives a successful refresh, ends a session, and one refresh runs at a time | Accepted |
| [2026-12-25](2026-12-25-sign-out-works-offline-server-logout-sent-later.md) | Signing out always succeeds on the device, and a server logout that could not be sent is sent later | Accepted |
| [2026-12-25](2026-12-25-public-reads-served-from-api-memory.md) | Anonymous public reads are served from the API's memory (24-hour entries cleared by writes, the import and the seed), so crawlers and landing visits don't wake Neon | Accepted |
| [2026-12-25](2026-12-25-design-photos-shared-in-fixtures-with-shown-coin-per-side.md) | Design photos are shared in the fixture and copied to each coin by the import; four additive columns record the coin each side's photo shows | Accepted |
| [2026-12-26](2026-12-26-api-marks-coins-that-do-not-count-in-a-set.md) | The API decides which coins count in a set and marks the others `notCounted`; the web only reads the mark | Accepted |
| [2026-12-26](2026-12-26-circulation-switch-is-private-to-the-set-owner.md) | "Circulation coins only" is the set owner's private setting and changes only the owner's numbers | Accepted |
| [2026-12-26](2026-12-26-collector-only-marks-come-only-from-cited-sources.md) | A coin is marked collector only when a saved source says so, never from its mintage, and an ambiguous mark is left off | Accepted |
| [2026-12-26](2026-12-26-coins-marked-on-want-lists-go-through-device-queue.md) | Coins marked as owned on a want list, online or offline, go through a queue in `localStorage` that the open app sends, and a sent mark keeps hiding its coin on lists requested before the send | Accepted |
| [2026-12-26](2026-12-26-only-a-deliberate-session-end-deletes-unsent-marks.md) | Whoever ends a session says whether it was deliberate: only sign-out and account deletion delete the coins marked on the device, and sign-out asks before losing unsent ones | Accepted |
| [2026-12-27](2026-12-27-browser-tests-cover-the-core-flows-only.md) | A small Playwright suite runs the real web app, API and a throwaway Postgres together, and covers only the core flows | Accepted |
| [2026-12-31](2026-12-31-render-migrations-use-neon-direct-address.md) | Render's migrate step connects through Neon's direct address, not the pooler | Accepted |
| [2027-01-01](2027-01-01-return-to-carried-through-login-and-sign-up.md) | Log-in and sign-up carry a `returnTo` path, checked by the shared `sanitizeReturnTo`, and a new account lands on the naming step instead of getting a copy automatically | Accepted |
| [2027-01-01](2027-01-01-catalog-and-quick-add-share-one-coin-search.md) | The catalog and quick add use one coin search, in `apps/api/src/catalog/coin-search.ts`, with one set of matching rules | Accepted |
| [2027-01-01](2027-01-01-catalog-search-selects-ids-with-sql-then-filters-in-prisma.md) | The catalog runs the shared search as a raw SQL id query and keeps its filters, sorting and paging in Prisma | Accepted |
| [2027-01-01](2027-01-01-catalog-titles-drop-a-variety-already-in-the-name.md) | Catalog row titles carry the year and mint mark, and leave out a variety whose words are already in the coin's name | Accepted |
| [2027-01-01](2027-01-01-set-pages-album-built-from-own-coins-with-owned-and-grade-overlay.md) | Checklist and collector's set pages build their album from the set's own coins and lay only the viewer's owned flag and grade over them | Accepted |
| [2027-01-01](2027-01-01-front-page-sample-photos-read-on-the-server-from-checklist.md) | The front-page sample stays static data and takes only its photos from the server's cached read of the Lincoln Wheat Cents checklist | Accepted |
| [2027-01-01](2027-01-01-owner-progress-public-only-through-opt-in-route.md) | A set owner's progress is public only through an opt-in route with a minimal fixed shape, where "not shared" looks the same as "no such set" | Accepted |
| [2027-01-01](2027-01-01-shared-progress-read-live-only-shared-ids-cached.md) | Shared progress is read from the database on every request, and the API caches only which sets are shared | Accepted |
| [2027-01-01](2027-01-01-shared-totals-follow-circulation-only-switch.md) | While an owner shares their progress, its totals follow their "Circulation coins only" switch | Accepted |
| [2027-01-01](2027-01-01-browser-keeps-owner-progress-in-component-state.md) | The browser keeps a set owner's shared progress in component state, outside TanStack Query | Accepted |

## Where else decisions live

- [`docs/system-design_v2.md`](../system-design_v2.md): the v2 architecture and its trade-off table (§6). This is the baseline the ADRs above amend.
- `docs/runs/<run id>/plan.md`: technical plans for the July and early August orchestrator runs.
- `docs/design/`: visual design briefs (album view, catalog sidebar). The catalog sidebar's API changes (multi-value `denomination`, `keyDateOnly`, `hideOwned`, `sort`, `GET /catalog/facets`) are specified there.
- `CLAUDE.md` and `.claude/rules/*.md`: current architecture summary and easy-to-break rules.

Not written up as ADRs, because they are covered elsewhere or are purely presentational: catalog contributions (`run_20260725_140648`, system design §4.7), variety and link in set coin lists (`run_20261006_215558`), album card redesign (`run_20261010_083926`), and the album and catalog redesigns (`run_20261011_095624` and `run_20261011_105146`, `docs/design/`).

## Adding a new ADR

The orchestrator writes ADRs for its runs (stage 6d, `orch-adr-writer`). To add one by hand,
copy an existing file. Name it `YYYY-MM-DD-short-slug.md` (the date the decision was made,
lowercase kebab-case slug) and add a row to the table above.

```markdown
# <the decision, stated as a sentence>

- **Status:** Accepted | Superseded by [YYYY-MM-DD-slug](YYYY-MM-DD-slug.md)
- **Date:** YYYY-MM-DD
- **Source:** <run id, PR or discussion>
- **Code:** <main files>

## Context
## Decision
## Alternatives considered
## Consequences
```

Don't edit an accepted ADR's decision. Write a new ADR that supersedes it, and change only
the old one's Status line.
