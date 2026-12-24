# A Commons file is never used when it names another country, and is listed for a human when it names a subject the circulation coin doesn't have

- **Status:** Accepted
- **Date:** 2026-12-24
- **Source:** check of all 16 Ukrainian photos after two Belarusian coins were found live on the site
- **Code:** `scripts/import-catalog/lib/image-match.ts`, `scripts/import-catalog/lib/commons.ts`, `apps/api/scripts/import-catalog-image-match-wrong-photos.spec.ts`

Supersedes [2026-11-22-commons-image-match-is-strict-and-lists-the-rest](2026-11-22-commons-image-match-is-strict-and-lists-the-rest.md).

## Context

7 of the 16 photos `find-images` had written were of another coin. Both causes were gaps in the text rules, reproduced on the recorded Commons data before the fix:

- **Country (2 photos).** Nothing compared the country. The crawl goes from `Category:Coins of Ukraine` through `Category:Kopeck (coin)` to "1 kopek coins" and "5 kopeks coins", which hold every country's kopecks, Belarusian ones included, and "kopek" is a unit word the matcher accepts.
- **Subject (5 photos).** A circulation coin skipped a file only when its text had a commemorative word ("commemorative", "anniversary", "річчя", …). Collector coins are mostly filed under their subject alone: "XXIV Winter Olympic Games", "тигр", "Національна поліція України", "golden", or an abbreviation ("P60", 60 years of Victory).

## Decision

The rules of the superseded ADR stay (denomination and year named, own subject for a commemorative, one side, licence gate unchanged, reverse first, ties listed). Two are added:

- **Another country is a rejection.** The title, the crawled categories, all of the file's Commons categories (`extmetadata.Categories`, now requested) and the author and credit must not name another country. Names come from `Intl.DisplayNames` in English, Ukrainian and Russian, plus word stems for the neighbours and issuers likely to turn up. A category that names Ukraine as well ("Russian invasion of Ukraine") doesn't count. A file rejected only by its full categories, author or credit is reported as `other-country`.
- **An unknown subject goes to a human.** For a circulation coin, every word of the title and of the crawled categories must be on a short list of generic words or belong to the coin's own type. Any other word on any file left for the coin makes the coin ambiguous, with all its files listed. The doubtful file is not just set aside: on the recorded crawl that turned ties into matches (`… 2006 (1).jpg` dropped for its "(1)", its twin then picked). When the file names the coin's own type only the title is held to this, but a gold or silver category always counts, because precious-metal versions repeat a circulation design and its name.

Commemoratives are not held to the second rule: they already need their own subject in full.

## Alternatives considered

- **A longer list of commemorative words.** Rejected: every new collector coin has a new subject, so the list is always behind, and each miss is a wrong photo on the site.
- **Leaving the shared kopek categories out of the crawl.** Rejected: it fixes this one route only, and a Ukrainian file placed there would be lost with it.
- **Matching on the file's description.** Not done: descriptions are free text in several languages, and one of the wrong files states the wrong denomination in its own description.

## Consequences

- More coins come out ambiguous, with collector coins listed for them. That costs a look, not a wrong photo.
- A harmless new word in a file name (a photographer, a mint) also sends the file to a human. Add it to `GENERIC_WORDS` only if it can never be a coin's subject.
- On a full crawl recorded on 2026-12-24 (3,968 files, 236 coins) the old rules match 16 coins, 7 of them wrong; the new ones match 9, all right, and list 58 instead of 39 as ambiguous. No coin matches that didn't before.
- The text still can't prove what the picture shows. `Монета 1 гривня 2021 року.png` has only generic words in its title, category and description, and shows a silver "30 years of Independence" bullion coin. The fixture diff is reviewed against the Commons page and the picture before commit.
- `--overwrite` still never removes an image, so a wrong one is deleted from the fixture by hand; the next import then clears its URL, source and licence on the coin.
