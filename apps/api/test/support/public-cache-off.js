// Every e2e suite writes rows straight through Prisma and then reads the public routes, which a
// cache in the app's memory would answer from before the write. So suites run with the public
// cache off (the same code path as PUBLIC_CACHE=off in production), except
// public-cache.e2e-spec.ts, which turns it back on and tests it against the real database.
process.env.PUBLIC_CACHE = 'off';
