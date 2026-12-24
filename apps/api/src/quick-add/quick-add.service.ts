import { Injectable, NotFoundException } from '@nestjs/common';
import {
  QUICK_ADD_RESULT_LIMIT,
  coinTypeKey,
  compareMintMarks,
  type CatalogCoin,
  type CoinTypeRef,
  type QuickAddCoin,
  type QuickAddCoinType,
  type QuickAddSearchResponse,
  type QuickAddTypeCoinsResponse,
  type QuickAddTypesResponse,
} from '@coin-collector/shared';
import { Prisma } from '../generated/prisma/client';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  FOLD_FROM,
  FOLD_TO,
  compareQuickAddCoins,
  matchesNothing,
  mintMarksFor,
  parseQuickSearch,
} from './quick-add-search';

/** The fields a search sorts on, read for every match before the first page is loaded. */
interface SortRow {
  id: string;
  country: string;
  denomination: string;
  name: string;
  year: number;
  mintMark: string;
  variety: string;
}

interface OwnedTypeRow {
  country: string;
  denomination: string;
  name: string;
  ownedCount: number;
  lastOwnedAt: Date;
}

const RECENT_TYPES_LIMIT = 3;

/** SQL twin of `foldSearchText` for one column (D3: no `unaccent` extension). */
function foldColumn(column: string): Prisma.Sql {
  return Prisma.sql`regexp_replace(translate(lower(${Prisma.raw(`"${column}"`)}), ${FOLD_FROM}::text, ${FOLD_TO}::text), '[^a-z0-9]+', ' ', 'g')`;
}

// Every field's folded words, joined by spaces, with a leading space so ' word' finds a word start.
const HAYSTACK = Prisma.sql`(' ' || ${foldColumn('name')} || ' ' || ${foldColumn('denomination')} || ' ' || ${foldColumn('variety')} || ' ' || ${foldColumn('country')})`;

function visibleTo(userId: string): Prisma.Sql {
  return Prisma.sql`("status" = 'approved' OR ("status" = 'pending' AND "submittedByUserId" = ${userId}))`;
}

function compareTypes(a: CoinTypeRef, b: CoinTypeRef): number {
  return (
    a.name.localeCompare(b.name, 'en') ||
    a.country.localeCompare(b.country, 'en') ||
    a.denomination.localeCompare(b.denomination, 'en')
  );
}

/** Coins of one type: year, then variety A to Z (none first), then mint mark order. */
function compareTypeCoins(a: SortRow, b: SortRow): number {
  return (
    a.year - b.year ||
    a.variety.localeCompare(b.variety, 'en') ||
    compareMintMarks(a.mintMark, b.mintMark) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

@Injectable()
export class QuickAddService {
  constructor(private readonly prisma: PrismaService) {}

  async search(userId: string, q: string): Promise<QuickAddSearchResponse> {
    const parsed = parseQuickSearch(q);
    const year = parsed.years.length === 1 ? parsed.years[0] : null;
    const recentKeys = (await this.recentTypes(userId)).map(coinTypeKey);
    const sort = (rows: SortRow[]) => rows.sort((a, b) => compareQuickAddCoins(a, b, recentKeys));

    let matches: SortRow[] = [];
    if (!matchesNothing(parsed)) {
      const conditions: Prisma.Sql[] = [visibleTo(userId)];
      if (year !== null) conditions.push(Prisma.sql`"year" = ${year}`);
      if (parsed.mintMarks.length === 1) {
        conditions.push(
          Prisma.sql`"mintMark" IN (${Prisma.join(mintMarksFor(parsed.mintMarks[0]))})`,
        );
      }
      for (const word of parsed.words) {
        conditions.push(Prisma.sql`${HAYSTACK} LIKE ${`% ${word}%`}`);
      }
      matches = sort(await this.sortRows(Prisma.join(conditions, ' AND ')));
    }

    let sameYear: SortRow[] = [];
    if (year !== null && matches.length <= 1) {
      const others = await this.sortRows(Prisma.sql`${visibleTo(userId)} AND "year" = ${year}`);
      const matchedId = matches[0]?.id;
      sameYear = sort(others.filter((row) => row.id !== matchedId)).slice(
        0,
        QUICK_ADD_RESULT_LIMIT,
      );
    }

    const page = matches.slice(0, QUICK_ADD_RESULT_LIMIT);
    const loaded = await this.loadCoins(
      userId,
      [...page, ...sameYear].map((row) => row.id),
    );
    const inOrder = (rows: SortRow[]) =>
      rows
        .map((row) => loaded.get(row.id))
        .filter((coin): coin is QuickAddCoin => coin !== undefined);

    return {
      total: matches.length,
      items: inOrder(page),
      year,
      sameYear: inOrder(sameYear),
    };
  }

  async types(userId: string): Promise<QuickAddTypesResponse> {
    const [all, owned] = await Promise.all([
      this.prisma.$queryRaw<
        {
          country: string;
          denomination: string;
          name: string;
          totalCount: number;
          byDesign: boolean;
        }[]
      >`
        SELECT "country", "denomination", "name", COUNT(*)::int AS "totalCount",
          BOOL_AND("variety" <> '') AS "byDesign"
        FROM "Coin" WHERE "status" = 'approved'
        GROUP BY "country", "denomination", "name"`,
      this.ownedTypes(userId),
    ]);
    const ownedByKey = new Map(owned.map((row) => [coinTypeKey(row), row]));
    const types: QuickAddCoinType[] = all
      .map((row) => {
        const ref = {
          country: row.country,
          denomination: row.denomination,
          name: row.name,
        };
        const key = coinTypeKey(ref);
        return {
          ...ref,
          key,
          ownedCount: ownedByKey.get(key)?.ownedCount ?? 0,
          totalCount: row.totalCount,
          byDesign: row.byDesign,
        };
      })
      .sort(compareTypes);
    const typeByKey = new Map(types.map((type) => [type.key, type]));
    const recent = newestFirst(owned)
      .map((row) => typeByKey.get(coinTypeKey(row)))
      .filter((type): type is QuickAddCoinType => type !== undefined)
      .slice(0, RECENT_TYPES_LIMIT);
    return { recent, types };
  }

  async typeCoins(userId: string, ref: CoinTypeRef): Promise<QuickAddTypeCoinsResponse> {
    const coins = await this.prisma.coin.findMany({
      where: {
        status: 'approved',
        country: ref.country,
        denomination: ref.denomination,
        name: ref.name,
      },
      select: CATALOG_COIN_SELECT,
    });
    if (coins.length === 0) {
      throw new NotFoundException('Coin type not found');
    }
    const quantities = await this.quantitiesOf(
      userId,
      coins.map((coin) => coin.id),
    );
    const withCopies: QuickAddCoin[] = coins
      .map((coin) => ({
        ...(coin as CatalogCoin),
        quantity: quantities.get(coin.id) ?? 0,
      }))
      .sort(compareTypeCoins);
    const type: QuickAddCoinType = {
      country: ref.country,
      denomination: ref.denomination,
      name: ref.name,
      key: coinTypeKey(ref),
      ownedCount: withCopies.filter((coin) => coin.quantity > 0).length,
      totalCount: withCopies.length,
      byDesign: withCopies.every((coin) => coin.variety !== ''),
    };
    return { type, coins: withCopies };
  }

  private sortRows(where: Prisma.Sql): Promise<SortRow[]> {
    return this.prisma.$queryRaw<SortRow[]>`
      SELECT "id", "country", "denomination", "name", "year", "mintMark", "variety"
      FROM "Coin" WHERE ${where}`;
  }

  /** The caller's types (approved coins only) with different coins owned and the newest owned-since. */
  private ownedTypes(userId: string): Promise<OwnedTypeRow[]> {
    return this.prisma.$queryRaw<OwnedTypeRow[]>`
      SELECT c."country", c."denomination", c."name", COUNT(*)::int AS "ownedCount",
        MAX(o."ownedAt") AS "lastOwnedAt"
      FROM "Ownership" o JOIN "Coin" c ON c."id" = o."coinId"
      WHERE o."userId" = ${userId} AND c."status" = 'approved'
      GROUP BY c."country", c."denomination", c."name"`;
  }

  /** R17: the 3 types with the newest owned-since, newest first. */
  private async recentTypes(userId: string): Promise<CoinTypeRef[]> {
    return newestFirst(await this.ownedTypes(userId)).slice(0, RECENT_TYPES_LIMIT);
  }

  private async quantitiesOf(userId: string, coinIds: string[]): Promise<Map<string, number>> {
    if (coinIds.length === 0) return new Map();
    const rows = await this.prisma.ownership.findMany({
      where: { userId, coinId: { in: coinIds } },
      select: { coinId: true, quantity: true },
    });
    return new Map(rows.map((row) => [row.coinId, row.quantity]));
  }

  private async loadCoins(userId: string, ids: string[]): Promise<Map<string, QuickAddCoin>> {
    if (ids.length === 0) return new Map();
    const [coins, quantities] = await Promise.all([
      this.prisma.coin.findMany({
        where: { id: { in: ids } },
        select: CATALOG_COIN_SELECT,
      }),
      this.quantitiesOf(userId, ids),
    ]);
    return new Map(
      coins.map((coin) => [
        coin.id,
        { ...(coin as CatalogCoin), quantity: quantities.get(coin.id) ?? 0 },
      ]),
    );
  }
}

function newestFirst(rows: OwnedTypeRow[]): OwnedTypeRow[] {
  return [...rows].sort(
    (a, b) =>
      new Date(b.lastOwnedAt).getTime() - new Date(a.lastOwnedAt).getTime() || compareTypes(a, b),
  );
}
