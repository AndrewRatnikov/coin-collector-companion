# The front-page sample stays static data and takes only its photos from the server's cached read of the Lincoln Wheat Cents checklist

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_192626` (front-page sample with real photos; the task asked for a server read through the existing cached read)
- **Code:** `apps/web/src/lib/server-home.ts`, `apps/web/src/lib/landing/lincoln-sample.ts`, `apps/web/src/lib/landing/landing-data.ts`, `apps/web/src/components/landing/home-page-view.tsx`

## Context

The front page's tappable sample is a fixed list of 24 Lincoln Wheat Cents (1909-1916) with its own ids, ownership and key dates, drawn without photos. It should show real photos, but it must never wait for the API in the browser.

## Decision

- `loadHomeInitialData` finds the checklist named exactly `Lincoln Wheat Cents` in the checklist list and reads it with `loadCanonicalSet` (the cached server read the checklist page uses). The read never throws.
- `matchSamplePhotos` matches each sample entry to a coin by year, mint mark and variety (null counts as empty) and copies only the photo fields (`CoinPhotoFields`). Ids, ownership, key dates and names stay those of the sample.
- The photos reach the page only as `initialData.samplePhotos`. The browser makes no API request for them. If a read fails or a coin has no match or no photo, that coin stays drawn.
- The same checklist id builds the sample's sign-up link, which starts that checklist after sign-up ([2027-01-01-return-to-carried-through-login-and-sign-up](2027-01-01-return-to-carried-through-login-and-sign-up.md)); without the id the link is `/signup`.
- When any sample coin has a photo, one line under the sample says the photos are examples of the design.

## Alternatives considered

- **Fetch the checklist in the browser.** Rejected: the sample must not wait for the API.
- **Replace the static sample with the checklist's own coins.** Rejected: the sample's ids, ownership and key dates have to stay, and its want-list grouping would change.

## Consequences

- A visit to `/` still costs the API nothing while the data cache is warm. When it is not, the checklist read starts after the list read, so the two requests are sequential, each under the server fetch timeout.
- The link is by checklist name and by year, mint mark and variety. Renaming the checklist or changing those values leaves the sample drawn, with no error. A unit test checks the 24 entries against `seed/templates/lincoln-wheat-cents.v2.json`.
