---
paths:
  - "apps/api/**"
---

# apps/api (NestJS + Prisma) gotchas

## DTOs and validation
- **`@Transform` does not run when the key is absent** from the request body (`ValidationPipe({ whitelist: true, transform: true })`). It only runs when the key is present, even as `null`. An optional field that needs a normalized default when omitted (e.g. `mintMark` / `variety` → `''`) must use a class-field initializer (`mintMark: string = '';`), not `@IsOptional()` + `@Transform` alone. When unsure, verify with a throwaway `plainToInstance` repro against the installed `class-transformer`.
- **`@IsUUID()` test fixtures must be real UUIDs.** `'11111111-1111-1111-1111-111111111111'` fails the RFC 4122 variant check. Use something like `'3fa85f64-5717-4562-b3fc-2c963f66afa6'`.

## Auth
- **Optional-auth routes** (first used by `GET /catalog?submittedByMe=true`): a route-level guard extending `AuthGuard('jwt')` that overrides only `handleRequest` to return `user ?? undefined` instead of throwing. Apply it with `@UseGuards(OptionalGuard)` alongside the route's `@Public()`, and never touch the global `APP_GUARD`. Pair it with `@OptionalCurrentUser()`, typed `AuthenticatedUser | undefined`; don't widen `@CurrentUser()`. Reuse this shape for any future optional-auth route.

## Prisma 7
- **Import the client from the generated folder, never from `@prisma/client`:** `PrismaClient`, `Prisma` (and `Prisma.PrismaClientKnownRequestError`), models and enums come from `src/generated/prisma/client` (relative path, e.g. `../generated/prisma/client`). `@prisma/client` itself now only holds the runtime the generated code loads; `require('@prisma/client')` throws `Cannot find module '.prisma/client/default'`. Services and specs must import the error class from the same module, or `instanceof` checks stop matching.
- **The generator is pinned to CommonJS** (`moduleFormat = "cjs"`, `importFileExtension = ""` in `schema.prisma`). Don't drop either: the api is CommonJS, and `.js` import extensions in the generated files break Jest's resolver.
- **Prisma 7 loads no `.env`.** The CLI gets `DATABASE_URL` from `prisma.config.ts` (which reads `apps/api/.env` if it exists), the app from Nest's `ConfigModule`, and each script (`scripts/*.ts`, `scripts/import-catalog`) loads `apps/api/.env` itself before building `PrismaClient` with a `PrismaPg` adapter. A new script must do the same.
- **`prisma.config.ts` sits outside `src`,** so `tsconfig.build.json` excludes it (like `prisma/` and `scripts/`); `nest build` fails with TS6059 otherwise. If a compiled `prisma.config.js` ever appears next to it, delete it: the CLI loads `.js` first and fails with "Failed to parse syntax of config file".

## Jest
- **Jest `rootDir` is `src`**, and `"roots"` also includes `<rootDir>/../scripts`. A `*.spec.ts` in any other top-level folder under `apps/api/` is silently never run: a false-pass risk. Add that folder to `roots` when you put specs there.
- **A spec under `apps/api/scripts` may import sources from `scripts/import-catalog` by relative path** (e.g. `apps/api/scripts/import-catalog-plan.spec.ts` imports `../../../scripts/import-catalog/lib/plan`), because `apps/api/tsconfig.json`'s `rootDir` is the repo root (`../..`). Don't narrow it back to `.`: `pnpm --filter api typecheck` then fails with TS6059 "not under 'rootDir'". The build's `rootDir` (`./src`) lives in `tsconfig.build.json`, so build output is unaffected.
- **A jest mock whose function takes no parameter fails `pnpm --filter api typecheck` against a `[number]` mock type, while an unused `_ms` parameter fails lint (`no-unused-vars`).** Symptom: `TS2322: Type 'Mock<Promise<void>, [], any>' is not assignable to type 'SleepMock'` after removing `_ms`. Give the mock explicit type arguments and drop the parameter: `jest.fn<Promise<void>, [number]>(async () => {})`.
- **`expect` takes one argument in api specs.** `apps/api` runs on Jest 30, not Vitest: `expect(value, 'message')` throws "Expect takes at most one argument." at runtime (and TS2554 in typecheck), so every test using it fails whatever the code does. To keep context in the failure output, compare a labelled object instead: `expect({ name, side }).toEqual({ name, side: 'reverse' })`. (`apps/web` uses Vitest, where the message argument is allowed.)
- **Fresh-worktree test failures:** see `.claude/rules/test-commands.md` (Prisma client + shared build).
- **e2e suites run in parallel against one shared database** (`jest-e2e.json` has no `--runInBand`; Verify ran 7 workers). An exact delta over table-wide numbers (e.g. `counts.all - before.all === 4` on `GET /sets/public`) fails intermittently because other suites insert rows in between. Scope exact checks to your own rows (a unique name token in `q`, then assert `total`), and assert table-wide numbers only as lower bounds (`toBeGreaterThanOrEqual`). To prove a value ignores a filter, query with a filter that matches nothing and check the unfiltered value still grew.
- **Run api tests through the package scripts** (`pnpm --filter api test` / `test:e2e`). Since NestJS 12 the `@nestjs/*` packages are ESM-only, and Jest's CommonJS runtime can load them only with Node's `--experimental-vm-modules` flag, which the scripts pass (`node --experimental-vm-modules ./node_modules/jest/bin/jest.js`). A bare `jest` or `pnpm exec jest` fails most suites with "Must use import to load ES Module": an environment error, not a broken test. IDE runners need `NODE_OPTIONS=--experimental-vm-modules`.

## Collection import

- **A catalog variety whose words are a subset of another variety's words (same country, denomination, year, mint mark) makes the collection CSV import ambiguous**, even though their natural keys differ. `varietyMatches` in `apps/api/src/collection-import/import-matcher.ts` accepts a match when one variety's normalised tokens contain the other's, so `Armed Forces of Ukraine` also matched `Ground Forces of the Armed Forces of Ukraine`. Symptom: `collection-csv-roundtrip.spec.ts` fails with `ambiguous` rows for new fixture coins that pass every natural-key uniqueness check. Fix: reword the new variety (keep it our own rendering) so neither token set contains the other; the round-trip spec enforces this for the whole fixture catalog.
