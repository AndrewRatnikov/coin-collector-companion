# scripts/import-catalog

Offline, manually-run, resumable/idempotent import of catalog data into the `Coin` table
(`docs/system-design_v2.md` §4.3, `docs/backlog_week1.md` task 4.1). Not part of the API's
request path — `GET /catalog` only ever reads Postgres.

## Running it

```
cd scripts/import-catalog
pnpm run import                       # imports every *.json file under fixtures/
pnpm run import fixtures/foo.json     # or import specific file(s) only
pnpm run import -- --check            # read-only pre-flight over every fixture: writes nothing
pnpm run import -- --check fixtures/foo.json   # pre-flight for specific file(s)
```

`--check` is the only option. A bare `--` is ignored; any other `--` option is an error that
exits 1 before any fixture is read or any database connection is made.

Needs `DATABASE_URL` pointed at the target Postgres instance. The script loads
`apps/api/.env` (the same one `apps/api` itself uses) when it exists; a `DATABASE_URL` already
set in the environment wins. Prisma 7 no longer loads `.env` files on its own.

The script imports the Prisma 7 client that `apps/api` generates into
`apps/api/src/generated/prisma` (git-ignored), and connects through the `@prisma/adapter-pg`
driver adapter. Run `pnpm --filter api exec prisma generate` first if the client hasn't been
generated yet. This package declares the same `@prisma/client`, `@prisma/adapter-pg` and `prisma`
versions as `apps/api`, so the generated code, its runtime and the adapter always match.

## What it does

For each fixture file (shape: `../fixtures/README.md`):

- sanitizes `mintMark`/`variety` — any of `null`/`undefined`/`"None"`/`"N/A"`/whitespace collapses
  to the literal `''` (the only representation of "no value" the DB's natural-key uniqueness
  constraint can dedupe against, §4.1/§4.3)
- gates every inline photo through the Commons license check
  (`docs/catalog-data-licensing.md` §2): only `Copyrighted: false` or `AttributionRequired: false`
  photos are imported; anything else (e.g. CC BY/BY-SA) is skipped. A coin has either its own
  `obverseImage` and/or `reverseImage`, or one `combinedImage` (a two-sided photo, with
  `obverseHalf: "left" | "right"`, default `"left"`), each `{ url, source, license, copyrighted,
  attributionRequired }`. They fill the `obverseImage*`, `reverseImage*` and `combinedImage*`
  columns (plus `combinedObverseHalf`). A coin that sets `combinedImage` together with a side
  photo, or a legacy `image` together with any of the three, stops the run with a
  `FixtureImageError` naming the coin
- reads a legacy single `image` block (what `find-images` writes) as one side: the obverse when
  its Commons file name has an obverse word (`obverse`, `obv`, `avers`, `аверс`) and no reverse
  word, the reverse otherwise (`legacyImageSide` in `lib/image.ts`)
- fills each side a coin doesn't set itself from its **design's shared photo** (the file-level
  `designs`, see [Shared design photos](#shared-design-photos)), and records the year and mint
  mark the photo shows (`obverseImageYear`/`MintMark`, `reverseImageYear`/`MintMark`)
- sets `defaultSide`, the side the app shows first: the coin's own `defaultSide`, else the
  file-level `defaultSide`, else `"obverse"`. Any other value stops the run. The design-series
  files (50 State, America the Beautiful, Presidential, …) set `"defaultSide": "reverse"` at file
  level
- merges physical specs (`diameterMm`, `weightG`, `thicknessMm`, `material`): a fixture's
  file-level `specs` object is the default, and a coin's own `specs` overrides it field by field
  (e.g. the 1943 steel cent). Per-coin `mintage` and `isKeyDate` are written as-is. Anything
  missing imports as `null` (or `false` for `isKeyDate`) and is simply not shown in the UI
- sets `collectorOnly`, true for a coin that was only sold to collectors and never issued for
  circulation: the coin's own `collectorOnly`, else the file-level `collectorOnly`, else `false`
  (`toCollectorOnly` in `lib/specs.ts`). A coin's `false` overrides a file-level `true`. It is
  compared and updated like any other field, so removing a mark and importing again sets the coin
  back to `false`. A file that uses it must cite its source in `collectorOnlySource`, which the
  import itself ignores (see [fixtures/README.md](fixtures/README.md#collector-only-coins-all-files))
- works out each coin's silver or gold content (`metal`, `purity`, `pureMetalOzt`) from those specs
  and a table of known US issues (see [Metal content](#metal-content))
- matches coins by their natural key (`country`, `denomination`, `year`, `mintMark`, `variety`)
  in batches, per file:
  1. one `findMany` reads every existing coin for the file's (`country`, `denomination`);
  2. a pure planner (`lib/plan.ts`, `planCoinImport`) sorts the file's coins into rows to
     create, rows whose name, photo fields, `defaultSide`, spec, `collectorOnly` or metal fields changed, and
     unchanged rows (`null` and a missing value count as equal). If a key appears twice in one file, the
     last entry wins. A fourth outcome is a **conflict**: a coin already stored on a fixture
     key whose `status` is not exactly `approved` (a pending or rejected user submission, or a
     missing status) is never updated and never created over, only reported (see
     [Conflicts with user submissions](#conflicts-with-user-submissions));
  3. one transaction per file writes the difference: `createMany` with `skipDuplicates`, in
     chunks of 1000 rows, then one `update` per changed row carrying only the changed fields.
     If anything throws, nothing from that file is written and the run stops there (files
     are processed one after another, as before)
- re-running on an already-imported database writes nothing (no transaction is opened), so
  resuming after a failure is safe
- never deletes coins: rows in the database that a fixture no longer lists are left alone
- logs one line per file: `<name> (<file>): N created, N updated, N unchanged, N conflicts, N total`,
  where total is the number of distinct natural keys in the file, conflicts included. In
  `--check` mode the line starts with `[check] `. Before it, one
  `conflict: <country> <denomination> <year> mintMark="..." variety="..." id=<coin id> status=<status>: not approved, left untouched`
  line per conflict: the key, the coin id and the status, never any submitter data
- conflicts don't stop the file or later files; after the last file the run prints how many
  conflicts it found and exits 1 if there was any, so the operator notices

The unit tests live in `apps/api/scripts/import-catalog-plan.spec.ts` (the planner),
`apps/api/scripts/import-catalog-metal.spec.ts` (metal content) and
`apps/api/scripts/import-catalog-import-coins.spec.ts` (arguments, write and check modes, exit
code, against a mocked Prisma client), and run with `pnpm --filter api test`.

## Shared design photos

Most US coins have no verified photo of their own year and mint mark, but they share a handful
of designs. A fixture lists each design once, with one obverse and one reverse photo, and every
coin of the design gets them ([ADR](../../docs/adr/2026-12-25-design-photos-shared-in-fixtures-with-shown-coin-per-side.md)):

```json
"designs": [
  {
    "name": "Morgan dollar",
    "years": { "from": 1878, "to": 1921 },
    "note": "Why this photo, what it shows, its Commons pages (ignored by the import)",
    "obverseImage": { "url": "…", "source": "…", "license": "…", "copyrighted": false,
                      "attributionRequired": false, "shows": { "year": 1880, "mintMark": "S" } },
    "reverseImage": { "…": "…", "shows": { "year": 1880, "mintMark": "S" } }
  }
]
```

- **Which coins.** A coin belongs to the design whose `years` range (inclusive) contains its
  year. Ranges may nest, and the narrowest wins: the 1976 Bicentennial designs sit inside the
  quarter's and the Eisenhower dollar's ranges. Ranges that partly overlap or are equal, a design
  without `name` or a valid range, a photo key other than `obverseImage`/`reverseImage`, or a
  design photo without `shows` stop the import with a `FixtureImageError` before any database call.
- **A design without photos** is allowed. Its coins get no shared photo, which keeps an outer
  design's photo off a design that looks different (the 1976 quarters, for which no verified
  photo exists).
- **The coin's own photo wins, side by side.** `obverseImage`, `reverseImage`, or a legacy `image`
  on the side its file name names, replaces the design's photo for that side only, even when the
  licence gate drops it. A coin with a `combinedImage` gets no design photo.
- **`shows`** is the year and mint mark of the coin in the photo (`mintMark` null or absent: no
  mark). It is required on a design photo and optional on a coin's own photo (not allowed on
  `combinedImage`). It is stored with the photo, and the coin page shows "Example photo: 1880-S
  Morgan Dollar" when it differs from the coin's own year or mint mark. Variety is not compared.
- **Same gate, stored per coin.** A design photo goes through `toImageFields` and the R2 manifest
  like any other photo, and the import writes it into each coin's photo columns. Changing or
  removing a design updates or clears every coin of the design on the next import. A photo the
  gate drops clears its `shows` columns too.
- **One pair per design.** A design that spans two files (Lincoln Memorial cents in the bronze
  and zinc files, Roosevelt dimes, Washington quarters) repeats the same pair in both;
  `upload-images` still fetches each URL once.

The tests are `apps/api/scripts/import-catalog-design-photos.spec.ts` (rules, import, clearing,
upload) and `apps/api/scripts/us-design-photos-fixtures.spec.ts` (the US fixtures: which files
carry designs, the licence gate, which coins end up with photos).

**Adding a design photo by hand.** Don't extend the matcher. Search Commons, open each picture,
and keep a file only if it is one side of a real circulation coin (no proof, replica, drawing or
promotional rendering), sharp, roughly square, and passes the licence gate. Record what it shows
in `shows`, and the reasons and both Commons page links in the design's `note`. A wrong picture is
worse than none.

## Metal content

`lib/metal.ts` fills three columns that the API uses for a coin's melt value: `metal` (`silver`,
`gold` or `none`), `purity` (0.9 for 90%) and `pureMetalOzt` (pure metal in troy ounces, 4
decimals). Fixtures don't list them. For each coin, the first rule that applies wins:

1. **A known US issue** from the table below (`country` is `USA`, exact denomination). It needs
   no weight and wins over the material text.
2. **The material text and weight.** The text must give one percentage directly before the metal,
   as in `Silver (90% silver, 10% copper)`; the pure weight is `weightG` × purity / 31.1034768.
   When both silver and gold have a percentage, the text must start with the main one.
3. **Otherwise `none`**, with no purity or weight. That covers coins without silver or gold,
   plated coins, "Silver" with no percentage, two percentages for the same metal (clad layers),
   and a missing weight.

| Known US issue | Years | Purity | Pure ozt | Source values |
|---|---|---|---|---|
| Dime | 1874-1964 | 0.9 | 0.0723 | 2.5 g, 90% ([Roosevelt dime](https://en.wikipedia.org/wiki/Roosevelt_dime)) |
| Quarter | 1874-1964 | 0.9 | 0.1808 | 6.25 g, 90% ([Washington quarter](https://en.wikipedia.org/wiki/Washington_quarter)) |
| Half Dollar | 1874-1964 | 0.9 | 0.3617 | 12.50 g ([Kennedy half dollar](https://en.wikipedia.org/wiki/Kennedy_half_dollar)); 0.36169 ozt ([Franklin half dollar](https://en.wikipedia.org/wiki/Franklin_half_dollar)) |
| Half Dollar (Kennedy, 40%) | 1965-1970 | 0.4 | 0.1479 | 11.50 g, 40% silver overall ([Kennedy half dollar](https://en.wikipedia.org/wiki/Kennedy_half_dollar)) |
| Nickel (wartime alloy) | 1942-1945 | 0.35 | 0.0563 | 5.000 g, 35% silver ([Jefferson nickel](https://en.wikipedia.org/wiki/Jefferson_nickel)) |
| Dollar (Morgan, Peace) | 1878-1935 | 0.9 | 0.7734 | 412.5 grains, 0.77344 ozt ([Morgan dollar](https://en.wikipedia.org/wiki/Morgan_dollar), [Peace dollar](https://en.wikipedia.org/wiki/Peace_dollar)) |

The sources were read on 2026-12-21. Wikipedia is the only outside reference used so far; a check
against a second one (such as the Red Book) is still to be done by hand.

- 1874 is the lower bound because these weights date from the Coinage Act of 1873. Earlier coins
  weigh slightly less, so they use rule 2 with their own weight.
- Nickels were struck in both alloys in 1942, so the nickel rule also needs a material text that
  says 35% silver. The copper-nickel coins get `none`.
- The dollar rule needs "Morgan" or "Peace" in the coin's name. Its weight is listed rather than
  derived because 26.73 g is itself rounded and would give 0.7735.

A change to these rules reaches stored coins on the next import, as an update of the changed
columns. Conflicts are skipped as usual, so user submissions that aren't approved keep `none`.

## Conflicts with user submissions

Users can submit coins that aren't in the catalog yet (/admin/submissions reviews them). A
pending or rejected submission is hidden from the catalog, and it can sit on the same natural key
as a coin a fixture adds. The import never overwrites such a row with the fixture's name, specs
and images, and can't create the official coin beside it (the key is unique), so it reports it as
a conflict and leaves it untouched.

**Pre-flight.** `pnpm run import -- --check` only reads: it runs the same plan for every fixture,
writes nothing, and prints the same per-file counts (created and updated are what a real run
would write) and conflict lines. It also exits 1 on any conflict. Run it against production
before the import under growth 2.9.

**Resolving a conflict is a human decision, never automatic.** For a **pending** submission, open
/admin/submissions and either:

- approve it: it becomes the catalog coin, and the next import updates it to the fixture's name,
  specs and images;
- edit its key before you approve it, if it is really a different coin: it then no longer sits on
  the fixture key, and the import creates the official coin; or
- reject it.

Then re-run the import (or `--check`).

A **rejected** row, including one you just rejected, keeps blocking its key: review decisions are
final ([2026-10-02 ADR](../../docs/adr/2026-10-02-submission-review-rules.md)), so the import keeps
reporting that key as a conflict and exiting 1. Clearing it needs a deliberate manual database
change (after checking nothing references the row), which this script never makes.

`seed:canonical` (`apps/api/scripts/seed-canonical-sets.ts`) refuses to link a non-approved coin
into a checklist: it stops the template with a `Coin not approved for template ...` error that
names the entry's key, the coin id and its status.

The import itself only reads local fixture JSON; it never fetches anything. To draft a new
fixture from Wikipedia, use the generator below and review its output before importing.

## Generating a fixture

```
cd scripts/import-catalog
pnpm run generate -- --article "Washington quarter mintage figures" --series "Washington Quarter" \
  --country USA --denomination Quarter --years 1932-1998 --out fixtures/us-quarters-washington.json
```

Arguments (all required; `--flag value` and `--flag=value` both work):

| Flag | Value |
|------|-------|
| `--article` | Title of the English Wikipedia mintage article, e.g. `Lincoln cent mintage figures` |
| `--series` | The fixture's `name`, e.g. `Washington Quarter` |
| `--country` | The fixture's `country`, e.g. `USA` |
| `--denomination` | Exactly one of `Cent`, `Nickel`, `Dime`, `Quarter`, `Dollar` |
| `--years` | Inclusive range `<from>-<to>`, e.g. `1932-1998`; rows outside it are skipped |
| `--out` | Output file ending in `.json`, relative to `scripts/import-catalog` (not the shell's cwd) |

A bad or missing argument prints the usage and exits 2 without any network request.

**The request.** The generator makes exactly one request to the MediaWiki API
(`action=parse`, `prop=wikitext|revid`, `formatversion=2`, `redirects=1`), with no retry, and
sends the `User-Agent` that `docs/catalog-data-licensing.md` §1 requires:
`coin-collector-companion/0.1 (https://github.com/AndrewRatnikov/coin-collector-companion)`.
Set the optional `WIKIPEDIA_CONTACT` environment variable to append a contact, e.g. the email
named in the licensing doc, without committing it:
`WIKIPEDIA_CONTACT='you@example.org' pnpm run generate -- …`. A failed request or an API error
(e.g. `missingtitle`) exits 1 and writes nothing.

**`sources/`.** The raw API response is saved verbatim, before any parsing, to
`sources/<Article_title>.<YYYY-MM-DD>.json`. Commit it together with the fixture: it is the
exact text (and revision id) the fixture was read from, so every row can be traced and
re-checked even after the article changes. The fixture's `sources` block records the article
URL, revision id, fetch date, that file's path and the licence note.

**What it reads.** Only tables with Year, Mint and Mintage columns (and an optional Comments /
Notes column); every other column, including one headed "Proof", is ignored. In short:

- Business strikes only: rows whose comment says proof, pattern, restrike or bullion are
  skipped, and so are whole tables whose caption or Mintage header says proof.
- `(P)`/`(D)`/… (struck there, no mark on the coin) becomes `mintMark: null`; `D`, `S`, `CC`, …
  are written as the mark.
- A mintage is only ever a figure the article gives (separators and footnotes stripped). An
  empty, "unknown", footnote-only, `^` ("included above") or approximate (`c9`, `>200`) cell
  gives `mintage: null`. Nothing is estimated or filled in.
- Varieties: a caption that names a design (a state, park or design type) becomes the variety
  only in years where tables with different designs meet (e.g. the 2009 DC and territory
  quarters). A row's comment becomes the variety only when it is needed to tell apart rows with
  the same year and mint mark. A `^` row without a comment that repeats another row's key is
  dropped as "included above".
- Any key that is still shared is written out as-is (never merged) and listed in the summary,
  because the import keeps only the last duplicate.
- Wide tables with one column per mint (50 State quarters, American Women quarters) are not
  read yet: they are listed as ignored, and a run that finds no rows exits 1 without writing
  `--out`.

It then prints a summary: rows per table and year range, rows with a null mintage, varieties
taken from row comments, skipped rows by reason, duplicate keys and ignored tables.

**What you fill in afterwards.** The generator leaves `specs`, `isKeyDate`, `defaultSide` and
images empty. Before importing, add the file-level (and any per-coin) `specs`, mark key dates,
add `"defaultSide": "reverse"` by hand for a design series (the reverse is what tells its coins
apart; without it the file falls back to the obverse), add photos (`obverseImage`,
`reverseImage` or `combinedImage`) only after the Commons licence check
(`docs/catalog-data-licensing.md` §2), set a variety by hand for every duplicate key the summary
lists, and check the note varieties it flags.

The parser's tests (`apps/api/scripts/import-catalog-wikitext.spec.ts`,
`import-catalog-mintage-tables.spec.ts`, `import-catalog-generate.spec.ts`) run offline with
`pnpm --filter api test`, against real excerpts saved in `apps/api/scripts/__fixtures__/wikipedia/`.

## Finding images

```
cd scripts/import-catalog
WIKIPEDIA_CONTACT='you@example.org' pnpm run find-images -- fixtures/ukraine-*.json --dry-run
```

`find-images` looks for a Wikimedia Commons photo of each coin in the given Ukrainian fixtures
and writes an `image` block into the fixture where exactly one file clears every rule below.
Ukrainian coins are excluded from copyright (Commons tags such files `{{PD-UAGov-Money}}`), but a
photo can carry its own licence, so the per-file gate of `docs/catalog-data-licensing.md` §2
still decides. Pass **all** Ukrainian fixtures in one run: coins of the same denomination and
year in other files (a circulation coin and a commemorative, say) are used to tell files apart.

| Flag | Effect |
|------|--------|
| `--dry-run` | Do everything, print the summary, write nothing |
| `--overwrite` | Also look for coins that already have an `image` (by default they are skipped); an existing image is never removed |

Paths are relative to `scripts/import-catalog`. A missing path, an unknown flag or a path not
ending in `.json` prints the usage and exits 2; so does a fixture that can't be read, isn't JSON
or isn't Ukrainian (`country` other than `Ukraine`), before any request is made.

**The requests.** One breadth-first crawl of `Category:Coins of Ukraine` and its subcategories
(4 levels deep, `list=categorymembers`, 500 per page, following `continue`), then
`prop=imageinfo` with `extmetadata` (Artist, Credit, LicenseShortName, Copyrighted,
AttributionRequired, Categories) for the candidate files only, at most 5 files per request. Requests go one
at a time and carry the same `User-Agent` as the generator (add a contact with
`WIKIPEDIA_CONTACT`). Each request waits 1 s before it is sent, so Wikimedia's rate limiter isn't
tripped; a full crawl of a few hundred categories takes a few minutes. HTTP 429, HTTP 5xx and
network failures are retried, up to 4 attempts in total: the wait honours `Retry-After` (in
seconds) or otherwise backs off 2 s, 4 s, 8 s, and each wait is capped at 60 s. Every retry prints
a line to stderr. A `Retry-After` above 60 s, a 4th failure, any other failed request or an API
error exits 1 and writes nothing: all writes happen after the last request. If 429s persist, wait
a while, make sure `WIKIPEDIA_CONTACT` is set, and run again (nothing was written, so re-running
is safe).

**Matching.** A wrong picture is worse than none, so the rules are strict:

1. Text is compared after normalising: lowercase, apostrophes dropped, every other non-letter,
   non-digit character a space. A file's text is its title (without `File:` and the extension)
   plus the names of the categories it was found in.
2. The file must name the coin's denomination (a number followed by a unit: `hryvnia`/`hryvni`/
   `hrivna`/`гривня`/`грн`, `kopiyka`/`kopiyok`/`kopek`/`копійка`/`коп`, …) and its year.
3. A circulation coin ignores files with a commemorative marker ("commemorative",
   "anniversary", "пам'ятна", "ювілейна", "річчя", "роковини").
4. Subject: every meaningful word (3+ letters, not "the", "of", …) of the coin's `variety`, or of
   its `titleUk`, must be in the file's text. Files that name another coin of the same year and
   denomination instead are dropped.
5. A commemorative coin needs its subject. A circulation coin that is the only type of its year
   may take a file that names no subject; if the year has several types and the file names
   none of them, the coin is listed as ambiguous.
6. The file must be a single side: width / height between 0.8 and 1.25 (side-by-side obverse
   and reverse composites are left out, a round crop would cut them in half).
7. The file must pass the existing licence gate in `lib/image.ts`: `Copyrighted` false or
   `AttributionRequired` false. Anything else (e.g. CC BY-SA) is rejected and listed.
8. Of what's left the reverse (the design side: "reverse", "rev", "реверс" in the title) wins;
   with no reverse, any side. One file left is a match; several are listed for a human.
9. A file that names another country is never used: in its title, in a category it was found in,
   in any of its Commons categories, or in its author or credit (`other-country` in the output
   when only the last two say so). Country names are read in English, Ukrainian and Russian. A
   category that names Ukraine too ("Russian invasion of Ukraine") doesn't count.
10. A circulation coin never takes a file that names a subject the coin doesn't have. Every word
   of the title, and of the categories it was found in, must be generic (the year, the
   denomination, "coin", "reverse", "Ukraine", "National Bank", …) or belong to the coin's own
   `variety`; a gold or silver category always counts as a subject. If any file left has such a
   word, the coin is **ambiguous** and all its files are listed for a human: leaving out only the
   doubtful file could turn a tie into a match. This is an allowlist
   (`GENERIC_WORDS` in `lib/image-match.ts`) because the subjects of collector coins can't be
   listed in advance: a harmless new word costs a look, not a wrong photo. It can't help with a
   collector coin whose title and categories are all generic, so still look at the picture.

Rules 9 and 10 were added on 2026-12-24, after 7 of 16 photos turned out to be of other coins
(`docs/adr/2026-12-24-commons-image-match-rejects-other-countries-and-unknown-subjects.md`).

**What is written.** `"image": { "url", "source", "license", "copyrighted",
"attributionRequired" }`, inserted after the coin's last member without reformatting anything
else in the file. `url` is Commons' 500 px thumbnail, as the API returns it: on `thumb.wikimedia.org`, or
on `upload.wikimedia.org` for a file too small to scale (the original file when there is no
thumbnail): it stays in the fixture as the record of the image's origin, and
the web app hotlinks it until `pnpm run upload-images` has copied it to R2 (see below). `source` is the
file's Artist (or its Credit when there is no Artist), HTML stripped; `license` is its
LicenseShortName; empty fields are left out. `find-images` still writes this legacy single
`image` block; the import puts it on the obverse or the reverse by its file name (see "What it
does"). To give a coin both sides, or a combined photo, edit the fixture by hand into
`obverseImage`/`reverseImage` or `combinedImage`.

**Output.** Per file and in total, `matched`, `ambiguous`, `none` and `skipped` (already had an
image) counts, how many of the none were rejected by the licence gate, then three lists to work
through by hand: ambiguous coins with their candidate files, coins rejected by the licence gate
with the files, and coins with no file (`no-match`, `not-single-side` when only composites
were found, `other-country`, or `unknown-host` when Commons served the file from a host the matcher
doesn't know).

**Manual steps (pending).** The tests (`apps/api/scripts/import-catalog-commons.spec.ts`,
`import-catalog-image-match.spec.ts`, `import-catalog-image-match-wrong-photos.spec.ts`,
`import-catalog-fixture-writer.spec.ts`,
`import-catalog-find-images.spec.ts`, run offline by `pnpm --filter api test` on recorded
responses in `apps/api/scripts/__fixtures__/commons/`) never touch the network. The real run is
done on Andrew's machine:

1. Run it with `WIKIPEDIA_CONTACT` set and `--dry-run`, read the three lists, then run it again
   without `--dry-run`.
2. Review the fixture diff: only `image` blocks should be added. Open a few URLs to check each
   is the right coin and side: read the description and categories on its Commons page and look at
   the picture, since a file name can be wrong either way. Add an ambiguous coin's image by hand
   if you want it.
3. Commit the fixtures, then run the production import (`pnpm run import`) under growth 2.9.
4. Check a Ukrainian coin page, the catalog list, the collection and a set album on a phone
   (320-390 px): round photos, not stretched, and the footer's Wikipedia credit still there.

## Uploading images to R2

```
cd scripts/import-catalog
pnpm run upload-images                                   # every fixture under fixtures/
pnpm run upload-images -- fixtures/<file>.json ...       # specific file(s) only
```

`upload-images` copies catalog images into the project's Cloudflare R2 bucket so the app no
longer depends on Wikimedia Commons to serve them
(`docs/adr/2026-12-01-catalog-images-hosted-in-cloudflare-r2.md`). It is the only code that
uploads anything: nothing in `apps/api` or `apps/web` does.

**What it selects.** Every coin photo and every design's shared photo (see
[Shared design photos](#shared-design-photos)) that passes the licence gate, `toImageFields` in
`lib/image.ts` (the same function the import uses, not a copy), so a CC BY or CC BY-SA image is
never uploaded (`docs/catalog-data-licensing.md` §4). The same URL used by several coins, designs
or files is handled once.

**What it does per image, one at a time.**

1. An image URL already in `image-manifest.json` counts as already present: no download, no R2
   call. The manifest is trusted, not re-checked against the bucket.
2. Otherwise it downloads the image from its fixture URL through the same request path as
   `find-images`: the same `User-Agent` (add a contact with `WIKIPEDIA_CONTACT`), a 1 s wait
   before each request, and the same retry cap for 429, 5xx and network failures.
3. The object key is content-addressed, `coins/<sha256 of the bytes>.<ext>`, with the extension
   from the Content-Type (`jpg`, `png`, `gif`, `webp`, `svg`; any other type is a failed image).
4. If the key already exists in the bucket (HeadObject), nothing is uploaded; otherwise it is
   uploaded with its Content-Type and `Cache-Control: public, max-age=31536000, immutable`.
5. The result is written to `image-manifest.json` right away.

**The manifest.** `scripts/import-catalog/image-manifest.json` is committed. It maps each fixture
image URL to `{ "key", "sha256", "bytes", "contentType", "uploadedAt" }`, sorted by URL. New
entries are inserted without reformatting the other lines, as the fixture writer does, so a
re-run's diff shows only the new images. Nothing prunes it, and nothing deletes R2 objects: an
image removed from a fixture keeps its entry and object until they are removed by hand.

**Output and exit codes.** One line per image (`uploaded: <url> -> <R2 URL>`,
`already present: <url>`, or `failed: <url>: <reason>` on stderr), then
`Images: N uploaded, N already present, N failed`. A failed image is reported and skipped and
never stops the others; the command still exits 0. It exits 2, before any network call, on an
unknown option or a path not ending in `.json`, on missing R2 variables, on a fixture that can't
be read, isn't JSON or has no `coins` array, and on a malformed manifest.

**Environment.** Read from `apps/api/.env` when it exists (like the import); values already set
in the environment win. All five are listed, empty, in `apps/api/.env.example`:

| Variable | Used by |
|----------|---------|
| `R2_ACCOUNT_ID` | upload only: the endpoint is `https://<account id>.r2.cloudflarestorage.com`, region `auto` |
| `R2_ACCESS_KEY_ID` | upload only (an R2 API token with write access to the bucket) |
| `R2_SECRET_ACCESS_KEY` | upload only |
| `R2_BUCKET` | upload only |
| `R2_PUBLIC_BASE_URL` | upload (for the printed URLs) and the import: the bucket's public URL |

They are for this local command and the local import only. **None of them goes into Render or
Vercel**: the API and the web app never talk to R2. Any of the five missing or blank makes the
command exit 2 with a message naming them, before any request.

**How the import uses it.** `pnpm run import` reads `image-manifest.json` (a local file, no
network call). When `R2_PUBLIC_BASE_URL` is set and the manifest has an entry for a coin's
image URL, that photo's URL column (`obverseImageUrl`, `reverseImageUrl` or `combinedImageUrl`)
becomes `${R2_PUBLIC_BASE_URL}/${key}`; otherwise it stays the fixture URL. The `*ImageSource` and
`*ImageLicense` columns are the Commons ones either way, and fixtures keep their Commons URLs.
`upload-images` uploads every cleared photo of a coin: `image`, `obverseImage`, `reverseImage` and
`combinedImage`. The import prints which of the two it is using.

**Manual steps (pending, growth 2.9).** The tests (`apps/api/scripts/import-catalog-upload-images.spec.ts`,
`import-catalog-image-manifest.spec.ts`, `import-catalog-commons-bytes.spec.ts`,
`import-catalog-import-coins.spec.ts`) use fakes for the bucket and the downloader and never touch
the network. The real run is done by hand: create the bucket and its public URL, fill in the five
variables in `apps/api/.env`, run `pnpm run upload-images`, commit `image-manifest.json`, then run
the production import with `R2_PUBLIC_BASE_URL` set and check a few coin pages.
