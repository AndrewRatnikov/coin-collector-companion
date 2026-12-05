---
paths:
  - "scripts/import-catalog/**"
---

# scripts/import-catalog gotchas

- **Entry files nothing imports aren't typechecked by any standard check.** Jest (via `apps/api`) only compiles what a spec imports, and `pnpm --filter api typecheck` doesn't reach entry files like `upload-images.ts`. A broken SDK call in an entry file passes every test. Typecheck the package itself.
- **`tsc --noEmit -p tsconfig.json` in this package fails with TS6059** ("not under 'rootDir'"), because its `rootDir` is `.` and it imports shared code from outside the package. Run it as `pnpm --filter @coin-collector/import-catalog exec tsc --noEmit -p tsconfig.json --rootDir ../..` instead.
- **Keep SDK clients (e.g. `@aws-sdk/client-s3`) only in the entry file**, behind a small interface in `lib/`, so specs pass fakes and never load the SDK or touch the network.
