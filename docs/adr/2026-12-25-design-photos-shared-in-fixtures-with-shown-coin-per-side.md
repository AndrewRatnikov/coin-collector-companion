# Design photos are shared in the fixture and copied to each coin by the import; four additive columns record the coin each side's photo shows

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** owner request in chat (photos for pre-1989 US designs, one verified pair per design, and an "Example photo" note on the coin page)
- **Code:** `scripts/import-catalog/lib/designs.ts`, `scripts/import-catalog/lib/image.ts`, `scripts/import-catalog/lib/plan.ts`, `scripts/import-catalog/lib/upload-images.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261225120000_add_coin_photo_shows/migration.sql`, `apps/web/src/lib/coin-sides.ts`, `apps/web/src/components/catalog/coin-plate.tsx`

## Context

Hundreds of US coins (706 in eleven fixture files) share a handful of designs, and Commons rarely has a verified, licence-cleared photo of a given year and mint mark. The owner asked for one verified obverse and reverse pair per design, stored once per fixture and not copied into every coin. A coin's own photo must win, removing a pair must clear it from every coin, and the coin page must say when the photo shows another year or mint mark ("Example photo: 1880-S Morgan Dollar"). To say that, the page needs to know which coin the photo shows.

## Decision

- **Fixture:** a file-level `designs` array. Each design has a `name`, an inclusive `years` range, and optional `obverseImage` and `reverseImage` blocks (the usual photo shape plus a required `shows: { year, mintMark }`). Ranges may nest, and the narrowest one wins (the 1976 Bicentennial inside 1965-1998), but they may not partly overlap or be equal; the import stops on such a file. A design with no photo is allowed, so an outer design's photo stays off a design that looks different (the 1976 quarters).
- **Import:** for each coin, `withDesignPhotos` fills each side the coin doesn't set itself from its design. A coin with a combined photo gets no design photo. The result goes through the existing licence gate, R2 mapping and planner. So the database stores the photo per coin, as before: no read path changes, and removing or changing a design clears or updates every coin on the next import.
- **Database:** four nullable columns on `Coin`: `obverseImageYear` (`Int?`), `obverseImageMintMark` (`String?`), `reverseImageYear`, `reverseImageMintMark`. The migration only adds columns, so it is safe while the old API still serves. The import writes them from `shows`; they are null when the side has no photo or the fixture doesn't say. They are in `CATALOG_COIN_SELECT`, so every coin read returns them, and they are optional on the shared `CatalogCoin` type so cached responses without them still fit.
- **Web:** `getExamplePhoto` (rule R7 in `coin-sides.ts`) compares the shown year and mint mark with the coin's own, ignoring variety. The plate caption and the lightbox show `coinDetail.examplePhoto` (EN/ES) for the side in front.
- **Upload:** `selectImageUrls` adds each design photo once. Its URL de-duplication means a pair shared by two files is downloaded and uploaded once.

## Alternatives considered

- **Copy the photo block into every coin.** Rejected by the owner: hundreds of copies to keep in step, and a removal would have to touch each one.
- **A `Design` table that coins reference.** Every coin read would need a join or a second query, the API shape would change, and the seed/import would gain a new entity. That's too much for what is fixture data.
- **Store the example note text, or no shown coin at all.** Text can't be translated or compared with the coin. Without the shown coin, the page can't tell an example photo from the coin's own photo.
- **A `shows` column for the combined photo too.** Designs take per-side photos only, and no coin needs it. It can be added later, additively.

## Consequences

- Four more columns on `Coin`, and fourteen photo columns in the import's compare list. The first import after deploy updates every coin of the eleven files.
- Variety isn't compared, so a 1976-D Type II dollar shows the Type I/II-agnostic 1976-D photo without a note. The fixture's design `note` says so.
- The note uses the coin's `name`, so series named in the plural read "1976-D Eisenhower Dollars".
- The migration must be applied before the first import that writes these columns. Render's build applies it on deploy.
