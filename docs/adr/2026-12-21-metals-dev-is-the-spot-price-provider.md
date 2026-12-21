# metals.dev is the spot price provider

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; the task asked to compare 2-3 providers and pick one; architect decision D2)
- **Code:** `apps/api/src/spot-prices/metals-dev.ts`, `apps/api/.env.example`, `render.yaml`

## Context

The daily job needs silver and gold prices in USD per troy ounce from an API with a free or cheap tier, with the key kept in an environment variable.

## Decision

`fetchMetalsDevPrices` calls `https://api.metals.dev/v1/latest` with `currency=USD` and `unit=toz`, a 10-second timeout, and the key from `METALS_DEV_API_KEY` (in `apps/api/.env.example`, and in `render.yaml` as `sync: false`). One call returns both metals. Error messages carry only a short cause, never the URL, because the key travels in the query string. Rows are stored with `source = 'metals.dev'`.

## Alternatives considered

- GoldAPI.io: works, but its next paid tier is $99/month.
- MetalpriceAPI: its free plan is for evaluation and excludes commercial use.
- gold-api.com: free with no key; kept as the fallback if metals.dev becomes unusable.

## Consequences

- One request a day uses about a third of the free monthly quota, and the terms allow showing prices publicly without attribution.
- The `source` column on `SpotPrice` lets a later provider switch be told apart in the data.
- The key is a query parameter, so it can appear in provider-side logs; it is not logged by this app.
