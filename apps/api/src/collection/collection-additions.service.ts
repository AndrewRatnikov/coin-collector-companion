import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  MAX_COPIES,
  type CoinGrade,
  type CollectionAdditionResponse,
  type CollectionAdditionResultItem,
  type OwnershipCurrency,
  type UndoCollectionAdditionResponse,
} from '@coin-collector/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCollectionAdditionDto } from './dto/create-collection-addition.dto';

type TransactionClient = Prisma.TransactionClient;

/** What one addition did to one coin, stored in `CollectionAddition.items`. */
interface StoredAdditionItem {
  coinId: string;
  added: number;
  wasOwned: boolean;
}

interface OwnershipRow {
  coinId: string;
  ownedAt: Date;
  grade: CoinGrade | null;
  quantity: number;
  pricePaid: Prisma.Decimal | null;
  currency: string | null;
  note: string | null;
}

const ROW_SELECT = {
  coinId: true,
  ownedAt: true,
  grade: true,
  quantity: true,
  pricePaid: true,
  currency: true,
  note: true,
} as const;

// Additions are kept this long for safe retry and Undo, then pruned per user on the next save.
const KEEP_ADDITIONS_MS = 30 * 24 * 60 * 60 * 1000;

// A roll of up to 1,000 coins may take longer than Prisma's 5 s default.
const LONG_TRANSACTION = { timeout: 20_000 };

function copiesLimitReached(): ConflictException {
  return new ConflictException('Copies limit reached');
}

function idUsedForOtherCoins(): UnprocessableEntityException {
  return new UnprocessableEntityException('Addition id already used for different coins');
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

function storedItemsOf(value: Prisma.JsonValue): StoredAdditionItem[] {
  if (!Array.isArray(value)) return [];
  const items: StoredAdditionItem[] = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { coinId, added, wasOwned } = entry as Record<string, unknown>;
    if (typeof coinId === 'string' && typeof added === 'number' && typeof wasOwned === 'boolean') {
      items.push({ coinId, added, wasOwned });
    }
  }
  return items;
}

/** The same coins and copies, whatever the order. */
function sameItems(
  stored: StoredAdditionItem[],
  requested: { coinId: string; copies: number }[],
): boolean {
  if (stored.length !== requested.length) return false;
  const copiesById = new Map(requested.map((item) => [item.coinId, item.copies]));
  return stored.every((item) => copiesById.get(item.coinId) === item.added);
}

function resultItem(
  stored: StoredAdditionItem,
  row: OwnershipRow | undefined,
  fallbackOwnedAt: Date,
): CollectionAdditionResultItem {
  return {
    coinId: stored.coinId,
    added: stored.added,
    wasOwned: stored.wasOwned,
    ownedAt: row?.ownedAt ?? fallbackOwnedAt,
    grade: row?.grade ?? null,
    quantity: row?.quantity ?? 0,
    pricePaid:
      row?.pricePaid === null || row?.pricePaid === undefined ? null : row.pricePaid.toFixed(2),
    currency: (row?.currency ?? null) as OwnershipCurrency | null,
    note: row?.note ?? null,
  };
}

/** R15: details a new coin gained after it was added, which Undo would delete. */
function hasSavedDetails(row: OwnershipRow, added: number): boolean {
  return (
    row.grade !== null ||
    row.pricePaid !== null ||
    (row.note !== null && row.note !== '') ||
    row.quantity > added
  );
}

@Injectable()
export class CollectionAdditionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Adds copies to what the caller owns, all or nothing (R24, R26). The addition id is inserted
   * first, so a repeat of the same id waits for the first save and then replays its result.
   */
  async add(userId: string, dto: CreateCollectionAdditionDto): Promise<CollectionAdditionResponse> {
    try {
      return await this.prisma.$transaction(
        (tx) => this.addInTransaction(tx, userId, dto),
        LONG_TRANSACTION,
      );
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      return this.replay(userId, dto);
    }
  }

  private async addInTransaction(
    tx: TransactionClient,
    userId: string,
    dto: CreateCollectionAdditionDto,
  ): Promise<CollectionAdditionResponse> {
    const now = new Date();
    await tx.collectionAddition.create({
      data: { id: dto.id, userId, items: [], createdAt: now },
    });

    const ids = dto.items.map((item) => item.coinId);
    const visible = await tx.coin.findMany({
      where: {
        id: { in: ids },
        OR: [{ status: 'approved' }, { status: 'pending', submittedByUserId: userId }],
      },
      select: { id: true },
    });
    if (visible.length < ids.length) {
      throw new NotFoundException('Coin not found');
    }

    // Lock the caller's rows for these coins so the cap check and the write see the same numbers.
    const existing = await tx.$queryRaw<{ coinId: string; quantity: number }[]>`
      SELECT "coinId", "quantity" FROM "Ownership"
      WHERE "userId" = ${userId} AND "coinId" IN (${Prisma.join(ids)})
      FOR UPDATE`;
    const haveById = new Map(existing.map((row) => [row.coinId, row.quantity]));
    if (dto.items.some((item) => (haveById.get(item.coinId) ?? 0) + item.copies > MAX_COPIES)) {
      throw copiesLimitReached();
    }

    // Adds to existing rows (keeping owned-since and details) and creates the rest with no details.
    // A row pushed over the cap by a concurrent write is skipped by the WHERE, and the 409 below
    // rolls everything back.
    const json = JSON.stringify(
      dto.items.map((item) => ({ coinId: item.coinId, copies: item.copies })),
    );
    const written = await tx.$queryRaw<{ coinId: string }[]>`
      INSERT INTO "Ownership" ("userId", "coinId", "quantity")
      SELECT ${userId}, v."coinId", v."copies"
      FROM jsonb_to_recordset(${json}::jsonb) AS v("coinId" text, "copies" int)
      ON CONFLICT ("userId", "coinId") DO UPDATE
        SET "quantity" = "Ownership"."quantity" + EXCLUDED."quantity"
        WHERE "Ownership"."quantity" + EXCLUDED."quantity" <= ${MAX_COPIES}
      RETURNING "coinId"`;
    if (written.length < dto.items.length) {
      throw copiesLimitReached();
    }

    const stored: StoredAdditionItem[] = dto.items.map((item) => ({
      coinId: item.coinId,
      added: item.copies,
      wasOwned: haveById.has(item.coinId),
    }));
    await tx.collectionAddition.update({
      where: { id: dto.id },
      data: { items: stored as unknown as Prisma.InputJsonValue },
    });
    await tx.collectionAddition.deleteMany({
      where: {
        userId,
        createdAt: { lt: new Date(now.getTime() - KEEP_ADDITIONS_MS) },
      },
    });

    const rows = await tx.ownership.findMany({
      where: { userId, coinId: { in: ids } },
      select: ROW_SELECT,
    });
    const rowById = new Map(rows.map((row) => [row.coinId, row as OwnershipRow]));
    return {
      id: dto.id,
      replayed: false,
      items: stored.map((item) => resultItem(item, rowById.get(item.coinId), now)),
    };
  }

  /** A repeated id: the stored result with the rows' current values; nothing is added again. */
  private async replay(
    userId: string,
    dto: CreateCollectionAdditionDto,
  ): Promise<CollectionAdditionResponse> {
    const addition = await this.prisma.collectionAddition.findUnique({
      where: { id: dto.id },
    });
    if (!addition || addition.userId !== userId) throw idUsedForOtherCoins();
    const stored = storedItemsOf(addition.items);
    if (!sameItems(stored, dto.items)) throw idUsedForOtherCoins();

    const rows = await this.prisma.ownership.findMany({
      where: { userId, coinId: { in: stored.map((item) => item.coinId) } },
      select: ROW_SELECT,
    });
    const rowById = new Map(rows.map((row) => [row.coinId, row as OwnershipRow]));
    const byRequest = new Map(stored.map((item) => [item.coinId, item]));
    const ordered = dto.items.map((item) => byRequest.get(item.coinId) as StoredAdditionItem);
    return {
      id: dto.id,
      replayed: true,
      items: ordered.map((item) => resultItem(item, rowById.get(item.coinId), addition.createdAt)),
    };
  }

  /**
   * Takes back exactly what one addition added (R15, R28). A coin that was owned before loses the
   * added copies but never goes below 1; a coin that was new is removed, which needs
   * `removeDetails` when details were saved since. Repeating it takes nothing back twice.
   */
  async undo(
    userId: string,
    id: string,
    removeDetails: boolean,
  ): Promise<UndoCollectionAdditionResponse> {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.$queryRaw<
        { userId: string; items: Prisma.JsonValue; undoneAt: Date | null }[]
      >`
        SELECT "userId", "items", "undoneAt" FROM "CollectionAddition" WHERE "id" = ${id} FOR UPDATE`;
      const addition = found[0];
      if (!addition || addition.userId !== userId) {
        throw new NotFoundException('Addition not found');
      }
      const stored = storedItemsOf(addition.items);
      const ids = stored.map((item) => item.coinId);
      if (ids.length === 0) {
        if (!addition.undoneAt) {
          await tx.collectionAddition.update({
            where: { id },
            data: { undoneAt: new Date() },
          });
        }
        return { id, items: [] };
      }

      const locked = await tx.$queryRaw<OwnershipRow[]>`
        SELECT "coinId", "ownedAt", "grade"::text AS "grade", "quantity", "pricePaid", "currency", "note"
        FROM "Ownership"
        WHERE "userId" = ${userId} AND "coinId" IN (${Prisma.join(ids)})
        FOR UPDATE`;
      const rowById = new Map(locked.map((row) => [row.coinId, row]));

      if (addition.undoneAt) {
        return {
          id,
          items: stored.map((item) => currentState(item.coinId, rowById.get(item.coinId))),
        };
      }

      if (!removeDetails) {
        const blocked = stored.some((item) => {
          const row = rowById.get(item.coinId);
          return !item.wasOwned && row !== undefined && hasSavedDetails(row, item.added);
        });
        if (blocked) throw new ConflictException('Coin has saved details');
      }

      const toDelete: string[] = [];
      const toLower: { coinId: string; quantity: number }[] = [];
      const after = new Map<string, number>();
      for (const item of stored) {
        const row = rowById.get(item.coinId);
        if (!row) continue;
        if (item.wasOwned) {
          const quantity = Math.max(1, row.quantity - item.added);
          after.set(item.coinId, quantity);
          if (quantity !== row.quantity) toLower.push({ coinId: item.coinId, quantity });
        } else {
          toDelete.push(item.coinId);
        }
      }

      if (toDelete.length > 0) {
        await tx.ownership.deleteMany({
          where: { userId, coinId: { in: toDelete } },
        });
      }
      if (toLower.length > 0) {
        const json = JSON.stringify(toLower);
        await tx.$executeRaw`
          UPDATE "Ownership" AS o SET "quantity" = v."quantity"
          FROM jsonb_to_recordset(${json}::jsonb) AS v("coinId" text, "quantity" int)
          WHERE o."userId" = ${userId} AND o."coinId" = v."coinId"`;
      }
      await tx.collectionAddition.update({
        where: { id },
        data: { undoneAt: new Date() },
      });

      return {
        id,
        items: stored.map((item) => {
          const quantity = after.get(item.coinId);
          return quantity === undefined
            ? { coinId: item.coinId, owned: false, quantity: 0 }
            : { coinId: item.coinId, owned: true, quantity };
        }),
      };
    }, LONG_TRANSACTION);
  }
}

function currentState(
  coinId: string,
  row: OwnershipRow | undefined,
): { coinId: string; owned: boolean; quantity: number } {
  return row
    ? { coinId, owned: true, quantity: row.quantity }
    : { coinId, owned: false, quantity: 0 };
}
