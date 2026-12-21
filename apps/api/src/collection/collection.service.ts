import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type {
  BulkSetOwnershipResponse,
  CoinGrade,
  CollectionMelt,
  OwnershipCurrency,
  OwnershipItem,
  OwnershipPatch,
  OwnershipValues,
  RemovedOwnership,
  SetOwnershipResponse,
} from '@coin-collector/shared';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { collectionMelt, createMeltAdder, loadLatestSpotPrices } from '../melt/melt';
import { PrismaService } from '../prisma/prisma.service';
import { FindCollectionQueryDto } from './dto/find-collection-query.dto';

// The ownership values a removal reads before deleting, so Undo can send them back.
const REMOVED_SELECT = {
  coinId: true,
  grade: true,
  quantity: true,
  pricePaid: true,
  currency: true,
  note: true,
} as const;

// A stored row's values; mocked rows may lack the new columns, so a missing quantity reads as 1
// and the others as null.
interface StoredValuesRow {
  grade?: CoinGrade | null;
  quantity?: number | null;
  pricePaid?: Prisma.Decimal | null;
  currency?: string | null;
  note?: string | null;
}

/** Prisma's Decimal as the wire's 2-decimal string ('0.00' for zero), or null. */
function priceToString(value: Prisma.Decimal | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toFixed(2);
}

function valuesOf(row: StoredValuesRow): OwnershipValues {
  return {
    grade: row.grade ?? null,
    quantity: row.quantity ?? 1,
    pricePaid: priceToString(row.pricePaid),
    currency: (row.currency ?? null) as OwnershipCurrency | null,
    note: row.note ?? null,
  };
}

function unpairedPrice(): BadRequestException {
  return new BadRequestException('pricePaid and currency must be set together');
}

@Injectable()
export class CollectionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * owned: true upserts the row and writes only the keys present in `changes` (absent = keep,
   * null clears). The price and its currency are always written together; the stored row is read
   * only when the result depends on it. owned: false deletes the row in one transaction with the
   * read of its values, returned as `removed`; `changes` is ignored then.
   */
  async setOwnership(
    userId: string,
    coinId: string,
    owned: boolean,
    changes: OwnershipPatch = {},
  ): Promise<SetOwnershipResponse> {
    if (!owned) {
      const [rows] = await this.prisma.$transaction([
        this.prisma.ownership.findMany({ where: { userId, coinId }, select: REMOVED_SELECT }),
        this.prisma.ownership.deleteMany({ where: { userId, coinId } }),
      ]);
      const removed = rows.length > 0 ? valuesOf(rows[0]) : null;
      return { coinId, owned: false, ownedAt: null, grade: null, removed };
    }

    // Only the keys being written; with no changes the call is create { userId, coinId }, update {}.
    const data: {
      grade?: CoinGrade | null;
      quantity?: number;
      pricePaid?: Prisma.Decimal | null;
      currency?: OwnershipCurrency | null;
      note?: string | null;
    } = {};
    if (changes.grade !== undefined) data.grade = changes.grade;
    if (changes.quantity !== undefined) data.quantity = changes.quantity;
    const price = await this.resolvePrice(userId, coinId, changes);
    if (price !== undefined) {
      data.pricePaid = price.pricePaid;
      data.currency = price.currency;
    }
    if (changes.note !== undefined) data.note = changes.note === '' ? null : changes.note;

    try {
      const row = await this.prisma.ownership.upsert({
        where: { userId_coinId: { userId, coinId } },
        create: { userId, coinId, ...data },
        update: data,
      });
      return { coinId, owned: true, ownedAt: row.ownedAt, ...valuesOf(row) };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new NotFoundException('Coin not found');
      }
      throw err;
    }
  }

  // The price and currency to write (always together), or undefined to leave both untouched.
  // Throws 400 when the request would leave a price without a currency or the reverse.
  private async resolvePrice(
    userId: string,
    coinId: string,
    { pricePaid, currency }: OwnershipPatch,
  ): Promise<{ pricePaid: Prisma.Decimal | null; currency: OwnershipCurrency | null } | undefined> {
    if (pricePaid === null) {
      if (currency !== undefined && currency !== null) throw unpairedPrice();
      return { pricePaid: null, currency: null };
    }
    if (pricePaid !== undefined) {
      if (currency === null) throw unpairedPrice();
      if (currency !== undefined) return { pricePaid: new Prisma.Decimal(pricePaid), currency };
      const storedCurrency = (await this.readStoredPrice(userId, coinId))?.currency ?? null;
      if (storedCurrency === null) throw unpairedPrice();
      return { pricePaid: new Prisma.Decimal(pricePaid), currency: storedCurrency as OwnershipCurrency };
    }
    if (currency === undefined) return undefined;

    const stored = await this.readStoredPrice(userId, coinId);
    const storedPrice = stored?.pricePaid ?? null;
    if (currency === null) {
      // Clearing the currency alone is allowed only when there is no price to keep company.
      if (storedPrice !== null) throw unpairedPrice();
      return undefined;
    }
    if (storedPrice === null) throw unpairedPrice();
    return { pricePaid: storedPrice, currency };
  }

  private readStoredPrice(userId: string, coinId: string) {
    return this.prisma.ownership.findUnique({
      where: { userId_coinId: { userId, coinId } },
      select: { pricePaid: true, currency: true },
    });
  }

  /**
   * Sets the same owned state for many coins at once (`PATCH /collection`).
   * Idempotent: owning an owned coin or un-owning a missing one is a no-op, and
   * existing `ownedAt` values are never touched. All-or-nothing on unknown coins.
   */
  async setOwnershipBulk(
    userId: string,
    coinIds: string[],
    owned: boolean,
  ): Promise<BulkSetOwnershipResponse> {
    const ids = [...new Set(coinIds)];

    if (owned) {
      const existing = await this.prisma.coin.count({ where: { id: { in: ids } } });
      if (existing < ids.length) {
        throw new NotFoundException('Coin not found');
      }
      try {
        await this.prisma.ownership.createMany({
          data: ids.map((coinId) => ({ userId, coinId })),
          skipDuplicates: true,
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
          throw new NotFoundException('Coin not found');
        }
        throw err;
      }
      return { coinIds: ids, owned: true };
    }

    const [rows] = await this.prisma.$transaction([
      this.prisma.ownership.findMany({ where: { userId, coinId: { in: ids } }, select: REMOVED_SELECT }),
      this.prisma.ownership.deleteMany({ where: { userId, coinId: { in: ids } } }),
    ]);
    const removed: RemovedOwnership[] = rows.map((row) => ({ coinId: row.coinId, ...valuesOf(row) }));
    return { coinIds: ids, owned: false, removed };
  }

  async findAll(userId: string, query: FindCollectionQueryDto): Promise<OwnershipItem[]> {
    const rows = await this.prisma.ownership.findMany({
      where: {
        userId,
        coin: {
          ...(query.country !== undefined ? { country: query.country } : {}),
          ...(query.year !== undefined ? { year: query.year } : {}),
        },
      },
      select: {
        userId: true,
        coinId: true,
        ownedAt: true,
        grade: true,
        quantity: true,
        pricePaid: true,
        currency: true,
        note: true,
        coin: { select: CATALOG_COIN_SELECT },
      },
      orderBy: { ownedAt: 'desc' },
    });
    const addMelt = await createMeltAdder(
      this.prisma,
      rows.map((row) => row.coin),
    );
    // The price leaves as a 2-decimal string, never as Prisma's Decimal.
    return rows.map((row) => ({
      ...row,
      ...valuesOf(row),
      coin: addMelt ? addMelt(row.coin) : row.coin,
    }));
  }

  /** Metal value of everything the user owns in silver and gold, at the latest spot prices. */
  async getMelt(userId: string): Promise<CollectionMelt> {
    const [rows, prices] = await Promise.all([
      this.prisma.ownership.findMany({
        where: { userId, coin: { metal: { in: ['silver', 'gold'] } } },
        select: { quantity: true, coin: { select: { metal: true, pureMetalOzt: true } } },
      }),
      loadLatestSpotPrices(this.prisma),
    ]);
    return collectionMelt(rows, prices);
  }
}
