# Commons thumbnails are accepted from thumb.wikimedia.org and stored as the API returns them

- **Status:** Accepted
- **Date:** 2026-12-24
- **Source:** old-against-new comparison of the photo matcher on a full Commons crawl (follow-up to PR 130)
- **Code:** `scripts/import-catalog/lib/image-match.ts`

Amends [2026-11-22-image-url-is-the-commons-500px-thumbnail](2026-11-22-image-url-is-the-commons-500px-thumbnail.md).

## Context

The Commons API now returns scaled thumbnails on `https://thumb.wikimedia.org/`. Originals, and files too small to scale, are still on `https://upload.wikimedia.org/`. The matcher only knew the second host, so it rejected 228 of 491 candidate files on 2026-12-24, and reported them as `no-match`, which hid the cause.

## Decision

`checkFile` accepts a thumbnail on either host, over https; the original must still be on `upload.wikimedia.org`. The URL is stored unchanged. A file rejected only for its host is reported as `unknown-host`.

## Alternatives considered

- **Rewriting to the old `upload.wikimedia.org/…/thumb/…` form.** It still answered 200 that day, but Commons no longer hands it out, so new fixtures would depend on a URL we built ourselves. The hand-added 2005 1 hryvnia photos use this form and work today.
- **Accepting any `*.wikimedia.org` host.** Rejected: a new host should be noticed, and `unknown-host` now shows it.

## Consequences

- Larger files, which are the better photos, can match again, so expect more matches and more ties. Each match still needs a look at the picture before commit.
- The web app needs no change: it shows coin photos with a plain `<img>` and has no image host allowlist. The upload command downloads whatever URL the fixture holds.
