# Melt value is computed on read, and the `melt` key is absent, null or an object

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; the user's task required compute on read; the key states are architect decision D3)
- **Code:** `apps/api/src/melt/melt.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/catalog/catalog.service.ts`, `apps/api/src/collection/collection.service.ts`, `packages/shared/src/index.ts`

## Context

Melt value is pure metal weight times the latest spot price. Storing it would make every coin row go out of date daily. The web app also has to tell "this coin has no precious metal" from "no price stored yet".

## Decision

Nothing is stored. `createMeltAdder` in `apps/api/src/melt/melt.ts` is called by the services: it returns `null` without any query when no coin in the response is silver or gold, otherwise it loads the latest price per metal once and returns a function that adds `melt` to a coin. On a coin, `melt` is:

- absent: no silver or gold (or no pure weight), or a route that has no melt values;
- `null`: precious coin, but no price stored for its metal;
- `{ metal, valueUsd, spot: { pricePerOztUsd, fetchedAt, stale } }`: `valueUsd` rounded to cents, `stale` true when the price is over 72 hours old (`isSpotPriceStale`).

Routes with `melt`: `GET /catalog/:id`, `GET /collection`, `GET /sets/canonical/:id`, `GET /sets/public/:id`, `GET /sets/:id/gaps`, `GET /sets/canonical/:id/gaps`.

## Alternatives considered

- A Nest interceptor: hides the logic from the services and would have to walk every response shape.
- Storing the value: ruled out by the task.

## Consequences

- Most catalog pages have no precious coin and cost no extra query.
- A new route that returns coins gets no `melt` until its service calls the adder; this is deliberate but easy to forget.
- Clients must handle all three states.
