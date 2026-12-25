import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
// The Prisma 7 client generated from apps/api/prisma/schema.prisma (prisma generate).
import { PrismaClient } from '../src/generated/prisma/client';
import { defaultCacheRefreshDeps, refreshPublicCaches } from '../../../scripts/import-catalog/lib/cache-refresh';

const TEMPLATES_DIR = join(__dirname, '..', '..', '..', 'seed', 'templates');

export interface SeedTemplateCoin {
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
}

export interface SeedTemplate {
  name: string;
  description?: string;
  coins: SeedTemplateCoin[];
}

// A structural subset of PrismaClient -- lets tests pass a plain mock object with
// only these three properties instead of a full PrismaClient (and no `as any` cast).
export type SeedPrismaClient = Pick<PrismaClient, 'coin' | 'canonicalSet' | 'canonicalSetCoin'>;

const VERSIONED_TEMPLATE = /^(.*)\.v(\d+)\.json$/;

/**
 * Keeps, for each template slug (the file name without its `.vN.json` suffix), only the
 * path with the highest N (compared as numbers, so v10 beats v2). Paths keep their input
 * order. A path without a version suffix is kept as is, so seedTemplateFile still rejects
 * it with parseTemplateVersion's error.
 */
export function latestTemplateVersions(paths: string[]): string[] {
  const newest = new Map<string, { path: string; version: number }>();
  for (const path of paths) {
    const match = basename(path).match(VERSIONED_TEMPLATE);
    if (!match) continue;
    const [, slug, version] = match;
    const current = newest.get(slug);
    if (!current || Number(version) > current.version) {
      newest.set(slug, { path, version: Number(version) });
    }
  }

  return paths.filter((path) => {
    const match = basename(path).match(VERSIONED_TEMPLATE);
    return !match || newest.get(match[1])?.path === path;
  });
}

// A published template version file is never edited: a correction is a new `.vN+1.json`
// beside it, and only the newest version of each template is seeded when no files are
// named. An operator who names files explicitly gets exactly those, old versions included.
// Exception: a template never seeded in production may be corrected in place in its v1 file
// (docs/adr/2026-11-26-mint-mark-is-what-is-struck-null-when-unmarked.md).
// A bare `--` is dropped: pnpm passes it through to the script (`pnpm run seed:canonical -- a.v1.json`),
// and it is never a template file.
export function resolveTemplatePaths(args: string[]): string[] {
  const fileArgs = args.filter((arg) => arg !== '--');
  if (fileArgs.length > 0) return fileArgs.map((arg) => resolve(arg));

  return latestTemplateVersions(
    readdirSync(TEMPLATES_DIR)
      .filter((file) => file.endsWith('.json'))
      .map((file) => join(TEMPLATES_DIR, file)),
  );
}

export function parseTemplateVersion(filePath: string): string {
  const base = basename(filePath, '.json');
  const match = base.match(/\.(v\d+)$/);
  if (!match) {
    throw new Error(
      `Template filename must end in a version suffix like ".v1.json" (got: ${filePath})`,
    );
  }
  return match[1];
}

export function loadTemplate(filePath: string): SeedTemplate {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as SeedTemplate;
}

async function upsertCanonicalSet(
  prisma: SeedPrismaClient,
  template: SeedTemplate,
  templateVersion: string,
) {
  const existing = await prisma.canonicalSet.findFirst({ where: { name: template.name } });
  const data = {
    name: template.name,
    description: template.description ?? null,
    source: 'seed-template',
    templateVersion,
  };

  if (existing) {
    return prisma.canonicalSet.update({ where: { id: existing.id }, data });
  }
  return prisma.canonicalSet.create({ data });
}

export async function seedTemplateFile(
  prisma: SeedPrismaClient,
  filePath: string,
): Promise<{ name: string; created: number; updated: number; total: number }> {
  const template = loadTemplate(filePath);
  const templateVersion = parseTemplateVersion(filePath);
  const canonicalSet = await upsertCanonicalSet(prisma, template, templateVersion);

  // Resolve every entry against the catalog before writing anything to
  // CanonicalSetCoin -- fail loudly and stop the whole file's write on the first
  // unresolved or non-approved coin (system-design_v2.md §4.4/§4.5), rather than partially seeding it.
  const resolvedCoins: Array<{ coinId: string; position: number }> = [];
  for (let index = 0; index < template.coins.length; index++) {
    const entry = template.coins[index];
    const coin = await prisma.coin.findUnique({
      where: {
        country_denomination_year_mintMark_variety: {
          country: entry.country,
          denomination: entry.denomination,
          year: entry.year,
          mintMark: entry.mintMark,
          variety: entry.variety,
        },
      },
    });

    if (!coin) {
      throw new Error(
        `Coin not found for template "${template.name}" (${filePath}) entry ${index}: ` +
          `${entry.country} ${entry.denomination} ${entry.year} mintMark="${entry.mintMark}" variety="${entry.variety}"`,
      );
    }

    // A pending or rejected submission on the key is hidden from the catalog: never link
    // it into a curated checklist (strict, so a missing status is refused too).
    if (coin.status !== 'approved') {
      throw new Error(
        `Coin not approved for template "${template.name}" (${filePath}) entry ${index}: ` +
          `${entry.country} ${entry.denomination} ${entry.year} mintMark="${entry.mintMark}" variety="${entry.variety}" ` +
          `id=${coin.id} status=${String(coin.status)}`,
      );
    }

    resolvedCoins.push({ coinId: coin.id, position: index + 1 });
  }

  const existingRows = await prisma.canonicalSetCoin.findMany({
    where: { canonicalSetId: canonicalSet.id },
  });
  const existingByCoinId = new Map(existingRows.map((row) => [row.coinId, row]));

  const toCreate = resolvedCoins.filter((c) => !existingByCoinId.has(c.coinId));
  let created = 0;
  if (toCreate.length > 0) {
    const result = await prisma.canonicalSetCoin.createMany({
      data: toCreate.map((c) => ({
        canonicalSetId: canonicalSet.id,
        coinId: c.coinId,
        position: c.position,
      })),
      skipDuplicates: true,
    });
    created = result.count;
  }

  let updated = 0;
  for (const c of resolvedCoins) {
    const existingRow = existingByCoinId.get(c.coinId);
    if (existingRow && existingRow.position !== c.position) {
      await prisma.canonicalSetCoin.update({
        where: { id: existingRow.id },
        data: { position: c.position },
      });
      updated++;
    }
  }

  console.log(
    `${template.name} (${filePath}): ${created} coin(s) created, ${updated} position(s) updated, ${template.coins.length} total`,
  );

  return { name: template.name, created, updated, total: template.coins.length };
}

/**
 * Seeds every file in order, then clears the API's and the web app's caches so the checklists show
 * at once. A failed file throws before the refresh; a failed refresh only warns.
 */
export async function runSeed(
  prisma: SeedPrismaClient,
  templatePaths: readonly string[],
  refresh: () => Promise<unknown> = () => refreshPublicCaches(defaultCacheRefreshDeps()),
): Promise<void> {
  // Sequential, not Promise.all: fails loudly and stops on the first bad file
  // rather than partially seeding several at once (system-design_v2.md §4.4/§4.5)
  // -- safe to do because re-running is idempotent (upsert-by-name / natural-key,
  // per file above).
  for (const filePath of templatePaths) {
    await seedTemplateFile(prisma, filePath);
  }
  await refresh();
}

export async function main(): Promise<void> {
  const templatePaths = resolveTemplatePaths(process.argv.slice(2));
  if (templatePaths.length === 0) {
    throw new Error(`No template files found in ${TEMPLATES_DIR}`);
  }

  // Prisma 7 neither loads .env nor connects without a driver adapter: read apps/api/.env
  // when it exists (environment variables take precedence), then connect through PrismaPg.
  const envFile = join(__dirname, '..', '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    await runSeed(prisma, templatePaths);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
