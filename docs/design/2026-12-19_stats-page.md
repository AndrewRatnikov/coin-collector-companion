# Your stats: a private page with a collection in numbers (2026-12-19)

Implementation brief for a page where a signed-in collector sees their own collection as numbers and simple charts. The artboards in this folder are static drawings with sample data: "today" is May 22, 2027, and every count, price and coin is invented. Their nav bars, coin discs and icons are approximations: keep the real `SiteNav`, `MobileTabBar` and coin discs (with photos where they exist). Use the app's tokens; don't hard-code hexes. Where an artboard and this text differ, this text wins.

**Status:** Chosen: Option B (Headline numbers, one section at a time), 2026-12-19. Canvas: https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw. Other options were explored on the canvas; this brief covers only B.

This is a small first version to test whether collectors use such a page at all, so it is built to be easy to remove: one route, one copy area, one pure module, one endpoint, two links. It needs the PRD changes at the end of this brief first.

## Problem

Collectors keep spreadsheets just to see their collection by country, year and metal, and the app, which already stores all of it, shows them only one count. They are motivated by watching progress grow, and today nothing shows that a set went from 25% to 79%. Copies and prices were added on 2026-12-12, so the data for a useful page now exists.

## Design

### Ways in

- **My sets summary strip**, [desktop](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-entry-desktop): a second link, "See your stats", beside "Open Collection" in the third tile. [Phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-entry-phone): the same link on its own line, last in the strip.
- **Collection page**, [phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-entry-collection-phone): "See your stats" under the totals line (under the subtitle when there is no totals line). Desktop: the same place. It shows only once the collection has loaded and holds at least one coin: not while loading, after a failed load, or on an empty collection. The strip needs at least one set to show; this link is how a collector who imported a spreadsheet and made no set finds the page.

### The page (`/dashboard/stats`)

[Desktop](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-desktop), [phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-phone). On the canvas the section chips and the set picker work.

1. **Title** "Your stats".
2. **Headline numbers**, always visible, in one `surface` strip: coins, added this year, total weight, total paid. Four across on desktop, two by two on phone. Numbers are mono 24px (20px on phone).
3. **Section chips**: Progress, Countries and years, Metals, Grades, Spending. One section shows at a time. On phone the chips scroll sideways and the chosen one is always in view.
4. **The chosen section**, in white cards. Each starts with one short sentence, then its chart or list.

**Progress** holds two cards.

- *Progress.* A picker, "Whole collection" or one set. A column per month: the light part is what you already owned, the dark part what you added that month. A one-line note names the biggest single day, and another says what the dates mean. "Show as table" opens the same numbers as a table. With [one set picked](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-phone-set), the columns show completion % on a 0 to 100% axis with lines at 25, 50, 75 and 100, and a list under the chart gives the date each milestone was reached.
- *Recent activity.* This month, this year, the average per week, and the last five coins added, each opening its coin page.

**Countries and years** holds two cards, side by side on desktop.

- *By country.* A bar per country, each opening Collection filtered to it. Under it, *By denomination* for the country chosen in a select; these rows are plain, not links.
- *By issue year.* A column per decade, each opening Collection filtered to those years.

**Metals** holds one card: a bar per metal, the number of coins without this data, then the total weight and how many coins have no weight recorded.

**Grades** holds one card: a bar per grade from G to UNC, then Ungraded in grey, then how many coins are below a set's minimum grade with a link to the want list.

**Spending** holds one card ([three currencies](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-currencies-phone)): a chip per currency when there is more than one, then for the chosen currency the total, the average per coin, the most expensive coin, a chart over time, and lists by country and by set.

## Rules

**Access and privacy**

- **R1. Owner only.** The page is inside `RequireAuth` and shows only the caller's data. Signed out, it redirects to log in exactly as `/dashboard` does.
- **R2. Never public.** No number from this page appears in server-rendered HTML, metadata, social images, JSON-LD, the sitemap, `llms.txt`, URLs, analytics or API logs. Nothing is added to public set pages. `/dashboard/stats` is already covered by the `/dashboard` line in `robots.ts`; add nothing to the sitemap.
- **R3. Analytics.** One new event, `stats_viewed`, with no properties: `track('stats_viewed', {})`, typed `Record<string, never>`. It is sent once each time the signed-in page is opened (mounted), before and regardless of the data loading, in every state including empty and error. Changing section, set, currency or language doesn't send it again. Coming back to the page does. `privacy.analyticsBody` names it (Copy).

**Where the numbers come from**

- **R4. Computed in the browser**, in one pure module without React, from two requests: `GET /collection` (the app's existing `['collection', {}]` query) and the new `GET /sets/memberships` (API). No chart library: plain SVG and CSS.
- **R5. The collection** is every ownership row of the caller, including their own submitted coins that are pending or rejected. A coin counts once, whatever its copies and however many sets hold it.
- **R6. Dates.** A coin's day is the calendar date of its `ownedAt` in the browser's time zone. "Today", "this month" and "this year" are in the same time zone; month and year are calendar ones.

**Headline numbers**

- **R7. Weight** is the sum of `weightG` × copies over coins with a weight. Under 1,000 g: grams with 1 decimal ("538.6 g"). From 1,000 g: kilograms with 2 decimals ("21.84 kg"). The tile is left out when no coin has a weight. `weightG` of 0 or null is "no weight".
- **R8. Paid** shows the currency with the most priced coins (ties: the order of `OWNERSHIP_CURRENCIES`). One more currency: "paid, plus €95.00". Two or more: "paid, plus 2 more currencies". The tile is left out when no coin has a price. A price of 0 is a price.
- **R9. Numbers and dates** use the page language: `formatMoney` for amounts, plain `Intl.NumberFormat` for counts and weight (the language's default grouping, no `useGrouping` override: 1234 is "1,234" in English and "1234" in Spanish, 12345 is "12.345" in Spanish), `Intl.DateTimeFormat` for dates ("Sep 14, 2026"). In the recent list the year is left out when it is this year.

**Sections and page state**

- **R10. Chips** are buttons with `aria-pressed` in a labelled group, in the app's chip style at 44px height. The order is fixed. Spending is left out when no coin has a price; the others always show.
- **R11. The section is in the URL**, as `?section=progress|countries|metals|grades|spending`, replaced (not pushed) on a chip tap, so Back from Collection or a coin page returns to the same section, and reload keeps it. No parameter, an unknown value, or `spending` with no prices means Progress. The picked set, country and currency and open tables are not kept on reload or navigation.
- **R12. Fewer than 10 coins** is the small state (States): no chips, no charts, and `section` is ignored. 10 or more shows the full page.

**Progress over time**

- **R13. Periods.** Count the calendar months from the month of the first owned coin to the current month, both included. Up to 12: one column per month. 13 to 36: one per calendar quarter. More: one per year. Every period in between gets a column, also when nothing was added. The current period is included as it stands today. For one set, the first month is that of the first coin owned in that set.
- **R14. Columns.** Height is the number owned at the end of the period (today, for the current one). Dark part: coins whose day is in that period. Light part: coins from before. For a set the same, as a share of the set's current coins.
- **R15. Labels.** The last column always has its value on top. The period with the most added has its value on top too, unless the label would touch a neighbouring column or label. For a set, the periods in which a milestone was reached are labelled instead, under the same condition. Month labels are short ("Sep"; first letter only on phone), quarters "Q3 26", years "2027"; on phone, quarters show every third label. **Axis:** every count and money chart (progress, issue years, spending) starts at 0 and has at most four equal steps, using the smallest step of 1, 2, 4 or 5 × 10ⁿ (n ≥ 0) that covers the tallest column; the axis ends at the first step at or above it. 148 gives 0 to 160 by 40; 4,812 gives 0 to 6,000 by 2,000. A gridline at every step. A set's chart is always 0 to 100% by 25.
- **R16. Sentence.** "You own {n} coins." plus the period with the most added; ties go to the latest. **When there is a chart:** only when coins were added in at least two different calendar months, whatever the period length and however long ago that was. Otherwise there is no chart, also when many months have passed since: see States. For a set, the same test on the set's owned coins.
- **R17. Big days.** A day with 20 or more coins added is a big day. The note under the chart names the single biggest one, if there is any (ties: the latest): "84 coins were added in one day, Sep 14, 2026." It never says "imported", because the app doesn't store that. The note about what dates mean (`stats.noteAll`) always shows. With a set picked, only `stats.noteSet` shows.
- **R18. The picker** lists "Whole collection", then every set of the caller with at least one coin, by localized name. It is left out when there is none. It is a native select.
- **R19. Set progress** is rebuilt from the set's coins today: each owned coin counts from its day. The percentage is `Math.round(owned / total × 100)`, as on My sets and the set page.
- **R20. Milestones.** 25, 50, 75 and 100% are each reached on the first day when owned ÷ total is at least that share (exact, not rounded). Several can share a day. The list always has four rows; a milestone not reached says "Not reached yet". Milestones exist only for a set: a whole collection has no total.
- **R21. All time only.** No time-range control in this version.

**Recent activity**

- **R22. Average per week** is the coins not added on a big day, divided by the weeks from the first owned day to today (days including both ends ÷ 7), with 1 decimal. It shows only when the first owned day is at least 28 days ago and at least one coin was not added on a big day. The note names the day when one big day was left out, gives the number of days when there are more, and is left out when there is none. "This month" and "this year" include big days.
- **R23. Last coins.** The five coins with the latest `ownedAt`; ties by year, then coin name, then id. Each row: the coin's disc, its name, year with mint mark, the date. The whole row is a link to `/catalog/[coinId]`.

**Breakdowns**

- **R24. Order and "Other".** Bars are sorted by count, then by name. Countries show the top 5, metals the top 6, denominations the top 8; the rest is one grey "Other (n …)" row, always last and never a link. If the rest is a single item, it is shown instead of "Other". Country, denomination and material names are shown as stored, not translated.
- **R25. Country sentence.** With one country: "All your coins are from {country}.", otherwise the top country. The denomination select lists every country of the collection in the same order as the bars, starting at the first.
- **R26. Issue years** are grouped by decade, from the earliest to the latest, empty decades included. At most 14 columns: if there are more decades, the first column is everything before the last 13 ("Before 1890"). The sentence names the biggest real decade; ties go to the earliest. On phone every fourth decade is labelled, on desktop every second.
- **R27. Links to Collection**, from the Countries and years section only. A country opens `/collection?country={name}`; a decade `/collection?yearFrom=1940&yearTo=1949`; "Before 1890" only `yearTo=1889`.
- **R28. Collection reads these three parameters once, when it opens**, into its existing filters. `country` must match one in the collection exactly, and a year must be exactly four digits; any other value is ignored, not repaired (`19a0` and `194` do nothing). Each parameter is judged on its own. The filter bar shows them and Clear removes them. The first change to any filter removes the parameters from the URL without a navigation, so a reload then starts unfiltered. This changes R22 of the 2026-12-12 price brief ("not in the URL") only for opening the page: filters a collector sets by hand still don't go in the URL. On phone the Years row starts open when a year came from the link.
- **R29. Metals** count coins, not weight or copies. A metal is the stored `material` with everything from the first "(" dropped and spaces trimmed and collapsed; values that then differ only in case are one metal, shown in its most frequent spelling. "Bronze (95% copper, 5% zinc)" is "Bronze"; "Brass-plated steel" stays its own metal. Nothing is inferred about precious-metal content. An empty or null material is "without this data".
- **R30. "Without this data" lines** are left out at 0. If no coin has a material (or a weight), the matching "None of your coins…" line replaces the bars (or the total).

**Grades**

- **R31.** All seven grades always show, worst to best, also at 0, with the page language's short names; Ungraded is last. The sentence names the most common grade (ties: the better one).
- **R32. Below minimum** counts each owned coin once if it fails `meetsMinGrade` in at least one of the caller's sets. An ungraded coin fails any minimum. This equals the number under "Upgrade wanted" on the want list. The line and its link are left out at 0. The extra sentence about ungraded coins shows when at least one counted coin is ungraded.
- **R33.** The link opens `/want-list#want-list-heading-upgrade`. That section renders only after its data loads, so the want list must scroll to the heading, and move focus to it, once it exists.

**Spending**

- **R34. Per currency, never converted, never added together.** Currency chips show only with two or more currencies, ordered as in R8, the first chosen. Everything below the sentence belongs to the chosen currency.
- **R35. Amounts.** `pricePaid` is the total for all copies, so every amount here is too. Sums are made in whole cents. Average = total ÷ coins with a price in that currency, rounded to the cent. Most expensive = the coin with the highest `pricePaid` (ties: the latest `ownedAt`), linked to its coin page.
- **R36. Over time** uses the whole collection's periods (R13) and each coin's day, with a note that this isn't the day it was paid. The chart and its heading show only when the coins priced in that currency were added in at least two different calendar months.
- **R37. By country** lists the top 5 and "Other", by amount. **By set** lists sets that hold at least one coin priced in that currency, by amount, then name: the first 10, then "n more sets not shown". A coin in two sets counts in both, so there is no total row and no "Other". The whole block is left out when there is no such set. Country and set rows are plain text, not links: they show amounts, which Collection neither shows nor filters by. The most expensive coin is the only link in this section.

**Charts and accessibility**

- **R38.** Every chart is one `role="img"` with a label that says what it shows (Copy). "Show as table" is a button with `aria-expanded` that shows a real `<table>` under the chart; closed, the table is not in the page. Progress: period, added, total. A set: period, added (a number of coins), total (how many of the set's coins were owned at the end of the period), complete (that total as a percentage of the set, rounded as in R19). Issue years: decade, coins. Spending: period, paid. In the issue-year table each decade is a link with the same target as its column; that is the keyboard and screen-reader way in, since the SVG columns are mouse and touch targets only, as tall as the plot.
- **R39.** Lists of bars are real lists with the number as text, so they need no table. Links have the label in `stats.rowOpens…`. Every target is at least 44px high, except SVG columns.
- **R40.** Colours: `accent-700` for added, `accent-400` for already owned, `accent` for single bars, `neutral-400` for Other and Ungraded, `neutral-200` gridlines. Text uses text tokens, never a bar colour. No tooltips and no animation.

## States

| State | Behaviour |
|---|---|
| No coins ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-empty-phone)) | Title, then one card in the pattern of `CollectionEmpty`: "Go to My sets" and "Import from CSV". No tiles or chips. Desktop: the same card, in a row. |
| 1 to 9 coins ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-small-phone)) | Tiles; a card "Your collection so far" with one line each for coins, countries, issue years, metals and grades; then Recent activity with the list only (up to five). Lists in those lines are sorted by count, then name, and never cut. The metal line is left out when no coin has a metal. Desktop: the two cards side by side. |
| One coin | As above: "You own 1 coin.", "coin" in the tile, "Issue year: 1944." |
| Everything added on one day ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-oneday-phone)) | No chart, legend, big-day note or table button: "They were all added on Sep 14, 2026." and "The chart starts once you add coins in another month." The same with several days in one month: "They were all added in September 2026." This holds however long ago it was (R16). No average when R22 hides it. The rest of the page is as usual. |
| A set whose owned coins were all added in one month | The sentence, the milestone list and the note, without the chart. |
| A set with no owned coins | "You don't own any coins from this set yet." and nothing else under the picker. |
| A complete set | 100%, with the date in the list. No special look. |
| No prices | No Paid tile and no Spending chip ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-noprices-phone)). |
| No grades (same artboard) | "None of your coins has a grade yet.", how to add one, and the below-minimum line if it applies. No bars. |
| Several currencies ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-currencies-phone)) | R8, R34. Two or three chips fit in a row; more wrap. |
| Thousands of coins ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-large-phone)) | Quarters or years (R13), numbers with the language's grouping, the axis as in R15. Long amounts in a tile wrap. |
| Loading, slow API ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-loading-phone)) | Title and skeletons for tiles, chips and one card, `aria-busy`. After 3 seconds the existing "Waking the server" line shows under them. The page waits for both requests. |
| Failed load ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-error-phone)) | If either request fails and has no cached data: title and the existing alert pattern with "Try again", which repeats the failed requests. No partial page. If a refetch fails while data is shown, the data stays. |
| Signed out | R1. |
| Spanish ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-es-phone)) | Labels wrap, nothing is cut at 375px. |
| Dark ([phone](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-dark-phone), [desktop](https://claude.ai/artifact/8m2UKgqGsVswNF8PHpnCTw#artboard-B-state-dark-desktop)) | Tokens only, no new colours. |
| Coins changed elsewhere | Both queries follow the app's existing invalidation, so the page is up to date when it is opened after marking a coin. |

Desktop is the 900px-and-wider layout; below it is the phone one. The page uses the dashboard's width and padding. On phone the nav bar title is "Your stats"; My sets stays the active item at every width.

## Components

Reused: `components/auth/require-auth.tsx`, `ui/skeleton.tsx`, `ui/server-waking-notice.tsx` with `lib/hooks/use-slow-loading.ts`, the coin discs (`ui/coin-disc.tsx`, `ui/placeholder-coin.tsx`), `CHIP_CLASSNAME` from `sets/add-coins-filter-chip.tsx`, `lib/money.ts`, the alert markup of `app/want-list/page.tsx`, `useCollection`.

Changed: `dashboard/my-sets-summary.tsx` and `app/collection/page.tsx` (the links; Collection also reads R28's parameters), `collection/collection-filter-bar.tsx` (Years row open from a link), `app/want-list/page.tsx` (R33), `lib/site-nav.ts` (phone title), `lib/analytics.ts` (R3).

New: the page, its section cards, a bar list, a column chart (used four times: progress, set progress, issue years, spending), a table toggle, and the pure stats module. Keep them in their own folder so the test can be removed in one go.

Unused after this: none.

## API

One new read-only endpoint, because no existing response lists the coins of all the caller's sets, and asking `GET /sets/:id/gaps` once per set grows with the number of sets.

- **`GET /sets/memberships`**, signed in only (no `@Public()`), declared before every `/sets/:id` route. Returns the caller's sets: `{ id, name, minGrade, coinIds: string[] }[]`, in any order, sets with no coins included. Coin ids only: no coin data, ownership, prices or grades. A fixed number of queries whatever the number of sets.
- No parameters, no pagination, no schema change, no migration. `GET /collection` doesn't change.
- The API must be live before the web: until then the page shows its failed-load state. My sets and Collection don't depend on it.

## Copy

A new dictionary area `stats` (`locales/en/stats.ts`, `locales/es/stats.ts`, prefix `stats`), so it can be removed as a whole. Keys written with "…" repeat the name before the slash with the new ending.

| Key | English | Spanish |
|---|---|---|
| `stats.title` | Your stats | Tus estadísticas |
| `stats.openLink` | See your stats | Ver tus estadísticas |
| `stats.loadingLabel` | Loading your stats | Cargando tus estadísticas |
| `stats.errorTitle` | We couldn’t load your stats. | No pudimos cargar tus estadísticas. |
| `stats.errorBody` | Check your connection and try again. | Revisa tu conexión e inténtalo de nuevo. |
| `stats.retry` | Try again | Intentar de nuevo |
| `stats.emptyTitle` | No numbers yet | Aún no hay números |
| `stats.emptyBody` | Mark coins as owned in any of your sets, or import the list you already keep in a spreadsheet. Your stats appear here. | Marca monedas como tuyas en cualquiera de tus colecciones o importa la lista que ya llevas en una hoja de cálculo. Tus estadísticas aparecerán aquí. |
| `stats.summaryLabel` | Summary | Resumen |
| `stats.tileCoinsOne` / `…Other` | coin / coins | moneda / monedas |
| `stats.tileThisYear` | added this year | añadidas este año |
| `stats.tileWeight` | total weight, all copies | peso total, todos los ejemplares |
| `stats.tilePaid` | paid | pagados |
| `stats.tilePaidPlusOne` | paid, plus {amount} | pagados, más {amount} |
| `stats.tilePaidPlusMany` | paid, plus {n} more currencies | pagados, más otras {n} divisas |
| `stats.sectionLabel` | Section | Sección |
| `stats.section.progress` | Progress | Progreso |
| `stats.section.countries` | Countries and years | Países y años |
| `stats.section.metals` | Metals | Metales |
| `stats.section.grades` | Grades | Conservación |
| `stats.section.spending` | Spending | Gasto |
| `stats.pickerLabel` | Show | Mostrar |
| `stats.pickerAll` | Whole collection | Todas tus monedas |
| `stats.ownCountOne` / `…Other` | You own 1 coin. / You own {n} coins. | Tienes 1 moneda. / Tienes {n} monedas. |
| `stats.biggestMonth` | The biggest month was {period}, with {n} added. | El mes con más altas fue {period}, con {n}. |
| `stats.biggestQuarter` | The biggest quarter was {period}, with {n} added. | El trimestre con más altas fue {period}, con {n}. |
| `stats.biggestYear` | The biggest year was {period}, with {n} added. | El año con más altas fue {period}, con {n}. |
| `stats.quarter` | Q{q} {year} | T{q} {year} |
| `stats.allOnOneDay` | They were all added on {date}. | Todas se añadieron el {date}. |
| `stats.allInOneMonth` | They were all added in {period}. | Todas se añadieron en {period}. |
| `stats.chartLater` | The chart starts once you add coins in another month. | El gráfico empieza cuando añadas monedas en otro mes. |
| `stats.legendAddedMonth` / `…Quarter` / `…Year` | added that month / added that quarter / added that year | añadidas ese mes / añadidas ese trimestre / añadidas ese año |
| `stats.legendBefore` | already owned | ya las tenías |
| `stats.bigDay` | {n} coins were added in one day, {date}. | {n} monedas se añadieron en un solo día, el {date}. |
| `stats.noteAll` | Built from the date each coin was last marked owned. Marking a coin again restarts its date, and coins you removed are not shown. | Se calcula con la fecha en que marcaste cada moneda como tuya por última vez. Si la vuelves a marcar, la fecha empieza de nuevo, y las monedas que quitaste no aparecen. |
| `stats.noteSet` | Uses the coins in this set today. A coin you added to the set later counts from the day you owned it. | Usa las monedas que esta colección tiene hoy. Una moneda que añadiste después cuenta desde el día en que la tuviste. |
| `stats.setComplete` | {set} is {percent} complete: {n} of {total} coins. | {set} está al {percent}: {n} de {total} monedas. |
| `stats.setNoneOwned` | You don’t own any coins from this set yet. | Aún no tienes ninguna moneda de esta colección. |
| `stats.milestoneNotReached` | Not reached yet | Aún no |
| `stats.milestonesLabel` | Milestones | Hitos |
| `stats.showTable` / `stats.hideTable` | Show as table / Hide table | Ver como tabla / Ocultar tabla |
| `stats.colPeriod` / `…Added` / `…Total` / `…Complete` / `…Decade` / `…Coins` / `…Paid` | Period / Added / Total / Complete / Decade / Coins / Paid | Periodo / Añadidas / Total / Completado / Década / Monedas / Pagado |
| `stats.chartProgressAlt` | Coins owned at the end of each period, from {first} in {firstPeriod} to {last} in {lastPeriod}. | Monedas que tenías al final de cada periodo: de {first} en {firstPeriod} a {last} en {lastPeriod}. |
| `stats.chartSetAlt` | Completion of {set} at the end of each period, from {first} in {firstPeriod} to {last} in {lastPeriod}. | Progreso de {set} al final de cada periodo: de {first} en {firstPeriod} a {last} en {lastPeriod}. |
| `stats.chartYearsAlt` | Coins by decade of issue. The {decade}s have the most, {n}. | Monedas por década de emisión. La de {decade} tiene más: {n}. |
| `stats.chartSpendingAlt` | Paid per period in {currency}. The highest is {period}, {amount}. | Pagado por periodo en {currency}. El más alto es {period}, {amount}. |
| `stats.recentTitle` | Recent activity | Actividad reciente |
| `stats.thisMonth` / `stats.thisYear` | this month / this year | este mes / este año |
| `stats.perWeek` | a week on average | por semana de media |
| `stats.perWeekNoteOne` | The average leaves out {date}, when {n} coins were added in one day. | La media no cuenta el {date}, cuando se añadieron {n} monedas en un solo día. |
| `stats.perWeekNoteMany` | The average leaves out {days} days when {min} or more coins were added. | La media no cuenta {days} días en los que se añadieron {min} monedas o más. |
| `stats.countryTitle` | By country | Por país |
| `stats.countryTop` | Your top country is {country}, with {n} of your {total} coins. | Tu país con más monedas es {country}, con {n} de {total}. |
| `stats.countryAll` | All your coins are from {country}. | Todas tus monedas son de {country}. |
| `stats.otherCountries` | Other ({n} countries) | Otros ({n} países) |
| `stats.otherDenominations` | Other ({n} denominations) | Otras ({n} denominaciones) |
| `stats.otherMetals` | Other ({n} materials) | Otros ({n} materiales) |
| `stats.rowOpensOne` / `…Other` | {label}, 1 coin. Open in Collection / {label}, {n} coins. Open in Collection | {label}, 1 moneda. Abrir en Colección / {label}, {n} monedas. Abrir en Colección |
| `stats.denominationTitle` | By denomination | Por denominación |
| `stats.denominationCountry` | Country | País |
| `stats.yearsTitle` | By issue year | Por año de emisión |
| `stats.yearsTopOne` / `…Other` | Your biggest decade is the {decade}s, with 1 coin. / …with {n} coins. | Tu década con más monedas es la de {decade}, con 1 moneda. / …con {n} monedas. |
| `stats.yearsHint` | Choose a bar to see its coins. | Elige una barra para ver sus monedas. |
| `stats.decade` | {decade}s | {decade} |
| `stats.before` | Before {year} | Antes de {year} |
| `stats.metalsTitle` | Metals and weight | Metales y peso |
| `stats.metalTopOne` / `…Other` | {metal} is your most common metal, in 1 coin. / …in {n} coins. | {metal} es tu metal más común, en 1 moneda. / …en {n} monedas. |
| `stats.metalNone` | None of your coins has a metal recorded. | Ninguna de tus monedas tiene un metal registrado. |
| `stats.withoutDataOne` / `…Other` | 1 coin without this data. / {n} coins without this data. | 1 moneda sin este dato. / {n} monedas sin este dato. |
| `stats.weightLabel` | total weight, counting all copies | peso total, contando todos los ejemplares |
| `stats.weightMissingOne` / `…Other` | 1 coin has no weight recorded and is not included. / {n} coins have no weight recorded and are not included. | 1 moneda no tiene peso registrado y no se incluye. / {n} monedas no tienen peso registrado y no se incluyen. |
| `stats.weightNone` | None of your coins has a weight recorded. | Ninguna de tus monedas tiene un peso registrado. |
| `stats.gradesTop` | You graded {n} of {total} coins. {grade} is the most common grade. | Has indicado la conservación de {n} de {total} monedas. La más común es {grade}. |
| `stats.gradesNone` | None of your coins has a grade yet. | Aún no has indicado la conservación de ninguna moneda. |
| `stats.gradesHowTo` | Open a coin you own and choose Edit details to add its grade. | Abre una moneda que tengas y elige Editar detalles para añadir su conservación. |
| `stats.ungraded` | Ungraded | Sin indicar |
| `stats.belowMinOne` / `…Other` | 1 coin is below the minimum grade of one of your sets. / {n} coins are below the minimum grade of one of your sets. | 1 moneda está por debajo de la conservación mínima de una de tus colecciones. / {n} monedas están por debajo de la conservación mínima de una de tus colecciones. |
| `stats.belowMinUngraded` | A coin without a grade counts as below. | Una moneda sin conservación indicada cuenta como inferior. |
| `stats.belowMinLink` | See “Upgrade wanted” | Ver “Por mejorar” |
| `stats.currencyLabel` | Currency | Divisa |
| `stats.pricedOne` / `…Other` | 1 coin has a price in {currency}. / {n} coins have a price in {currency}. | 1 moneda tiene precio en {currency}. / {n} monedas tienen precio en {currency}. |
| `stats.pricedSeveral` | Coins with a price: {list}. Currencies are never converted. | Monedas con precio: {list}. Las divisas nunca se convierten. |
| `stats.totalPaid` | total paid, all copies | total pagado, todos los ejemplares |
| `stats.averagePaid` | average per coin | media por moneda |
| `stats.mostExpensive` | most expensive: | la más cara: |
| `stats.spendByMonth` / `…Quarter` / `…Year` | By month / By quarter / By year | Por mes / Por trimestre / Por año |
| `stats.spendDateNote` | By the date each coin was marked owned, not the date you paid. | Según la fecha en que marcaste cada moneda como tuya, no la fecha en que la pagaste. |
| `stats.spendBySet` | By set | Por colección |
| `stats.spendSetNote` | A coin in two sets counts in both. | Una moneda que está en dos colecciones cuenta en ambas. |
| `stats.moreSetsOne` / `…Other` | 1 more set not shown. / {n} more sets not shown. | 1 colección más sin mostrar. / {n} colecciones más sin mostrar. |
| `stats.smallTitle` | Your collection so far | Tu colección hasta ahora |
| `stats.smallCountries` | By country: {list}. | Por país: {list}. |
| `stats.smallYears` / `stats.smallYear` | Issue years: {from} to {to}. / Issue year: {year}. | Años de emisión: de {from} a {to}. / Año de emisión: {year}. |
| `stats.smallMetals` | By metal: {list}. | Por metal: {list}. |
| `stats.smallGraded` | Graded: {n} of {total}. | Con conservación indicada: {n} de {total}. |
| `stats.smallNote` | Charts appear once you own {n} coins. | Los gráficos aparecen cuando tengas {n} monedas. |

Changed string:

| Key | English | Spanish |
|---|---|---|
| `privacy.analyticsBody` | In the list in brackets, after "and sending a data report, with its category only", add: ", and opening your stats page, with none of its numbers" | After "y el envío de un informe de datos, solo con su categoría", add: ", y abrir tu página de estadísticas, sin ninguno de sus números" |

Reused: `collection.emptyPrimaryCta`, `collection.importLink`, `common.serverWaking`, `grade.short.*`. `{period}` is a month with its year in the page language ("September 2026"), `stats.quarter`, or a year.

## Out of scope

- A time-range control, custom dates, and comparing periods.
- Market or melt value, fine-metal content, fun facts, rarity or key-date figures, comparison with other collectors.
- Converting currencies, or adding them together.
- Filters for denomination, metal or grade on Collection, and links from those rows.
- Editing "Owned since", storing that a coin was imported, or keeping a history of removed coins.
- Sharing, printing or exporting the page.
- Tooltips, animation and a chart library.

## Handoff for `/run-dev`

The render review needs an account with at least 12 owned coins from two countries over at least two months, one day with 20 or more of them, copies on one coin, prices in USD and EUR, some grades, one coin with no material and no weight, and two sets: one with a minimum grade and past 75%, one with nothing owned. Also an account with 3 coins, and an empty one.

| Route | State | Look for |
|---|---|---|
| `/dashboard` | desktop and 375px | "See your stats" in the strip |
| `/collection` | desktop and 375px | the link under the totals line |
| `/dashboard/stats` | Progress, desktop and 375px | tiles, chips, two-tone columns, big-day note, dates note, recent list |
| `/dashboard/stats` | a set picked, 375px | 0 to 100% axis, four milestone rows |
| `/dashboard/stats` | a set with nothing owned | one sentence, no chart |
| `/dashboard/stats` | table open | the same numbers as the chart |
| `/dashboard/stats?section=countries` | desktop and 375px | country links, plain denomination rows, decade columns |
| `/dashboard/stats?section=metals` | 375px | brackets dropped from names, "without this data", weight counting copies |
| `/dashboard/stats?section=grades` | 375px, English and Spanish | all seven grades, Ungraded last, want-list link |
| `/dashboard/stats?section=spending` | desktop and 375px | currency chips, no converted or combined total, the chosen chip in view |
| `/collection?country=USA`, `/collection?yearFrom=1940&yearTo=1949` | opened from a bar | the filter bar shows the filter, and the count equals the bar's |
| `/want-list#want-list-heading-upgrade` | opened from the link | scrolled to "Upgrade wanted" |
| `/dashboard/stats` | 3 coins; no coins; loading; failed load | as in States |
| `/dashboard/stats` | Spanish, 375px; dark, both widths | nothing cut; tokens only |
| `/sets/public/[id]`, `/sitemap.xml`, `/llms.txt` | | unchanged |

The Architect must not decide differently on: the route and both links; computing in the browser with one new endpoint (R4); never saying "imported" (R17); exact milestones (R20); coins counted once but weight and price for all copies (R5, R7, R35); the metal rule (R29); no conversion (R34); plain denomination rows; an event without values (R3).

## PRD changes needed

- **`docs/prd_v2.md`, Requirements:** add one: "A signed-in collector has a private stats page: progress over time for the collection and for each set, recent activity, and breakdowns by country, denomination, issue year, metal, grade and spending. It uses only data already stored, is never shown to anyone else, and says where its dates come from." Mark it as a first version that is being tested and may be removed.
- **`docs/prd_v2.md`, the premium table, "Catalog scopes" row** (candidate "Deeper analytics"): remove "progress charts over time", which is now in the free scope. Keep the melt figure deferred and reword it: "metal-content figures by fine weight (e.g. 'your collection contains 4.2oz of pure silver') and melt value". Add: "The stats page's metal breakdown is different: it counts coins by their recorded metal and adds up gross weight. It says nothing about precious-metal content."
- **`docs/prd_v2.md`, the paragraph under that table:** it says coins have no metal or weight fields. Correct it: `material` and `weightG` exist now, with gaps; what is missing is value and fineness data.
- **`docs/design/2026-12-12_price-quantity-note.md`:** its "Out of scope" lists charts of spending, and its R22 keeps Collection filters out of the URL. Add a line to each pointing to this brief.
- **`docs/system-design_v2.md`:** `GET /sets/memberships` in the API contracts, the route `/dashboard/stats`, and `stats_viewed` in the analytics event list.

## Open questions

None.
