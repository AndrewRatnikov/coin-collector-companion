import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, UserSet } from '../generated/prisma/client';
import { DEFAULT_PUBLIC_SET_SORT, getCoinName, hasOwnershipDetails, meetsMinGrade } from '@coin-collector/shared';
import type {
  CanonicalSetDetail,
  CanonicalSetSummary,
  CatalogCoin,
  ChecklistProgressItem,
  CoinGrade,
  GapSlot,
  GapViewResponse,
  PublicSetOrigin,
  PublicSetSort,
  PublicSetsResponse,
  SetMembership,
  SetSourceUpdates,
  SharedSetProgress,
  SuggestedCanonicalSet,
  UserSetCoinSummary,
  UserSetDetail,
  UserSetListItem,
  UserSetsSummaryResponse,
  UserSetSummary,
  WantListResponse,
} from '@coin-collector/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { createMeltAdder, hasPreciousContent, meltAdderFor } from '../melt/melt';
import type { MeltCoinFields } from '../melt/melt';
import { PublicCacheService } from '../public-cache/public-cache.service';
import { buildWantList } from './want-list';
import { isNotCounted, withoutCirculationOnly } from './counted-coins';
import { buildSharedProgress, withoutShareProgress } from './shared-progress';
import { buildChecklistProgress } from './checklist-progress';
import { CreateSetDto } from './dto/create-set.dto';
import { UpdateSetDto } from './dto/update-set.dto';
import { PatchSetCoinsDto } from './dto/patch-set-coins.dto';
import { ApplySourceUpdatesDto } from './dto/apply-source-updates.dto';
import { FindPublicSetsQueryDto } from './dto/find-public-sets-query.dto';

const MAX_LIMIT = 100;

/** One message for "sharing is off" and "no such set", so the answer doesn't tell them apart. */
const PROGRESS_NOT_FOUND = 'Progress not found';

/** The cache key of an anonymous GET /sets/public: the effective query, in a fixed order. */
export function publicSetsCacheKey(query: FindPublicSetsQueryDto): string {
  return `sets:public:list:${JSON.stringify([
    query.page,
    Math.min(query.limit, MAX_LIMIT),
    (query.q ?? '').trim(),
    query.origin ?? null,
    query.sort ?? DEFAULT_PUBLIC_SET_SORT,
  ])}`;
}

// Read-only Prisma access shared by the plain client and an interactive transaction.
type PrismaReader = Pick<Prisma.TransactionClient, 'canonicalSet' | 'canonicalSetCoin' | 'userSet' | 'userSetCoin'>;

// Loose `!= null`: rows read without the clone FK fields count as "no source".
function hasSource(set: Pick<UserSet, 'clonedFromCanonicalId' | 'clonedFromUserSetId'>): boolean {
  return set.clonedFromCanonicalId != null || set.clonedFromUserSetId != null;
}

// GET /sets/public?origin=: how a set was started. Also the bare clauses of the origin counts.
const PUBLIC_ORIGIN_WHERE: Record<PublicSetOrigin, Prisma.UserSetWhereInput> = {
  checklist: { clonedFromCanonicalId: { not: null } },
  collector: { clonedFromUserSetId: { not: null } },
  blank: { clonedFromCanonicalId: null, clonedFromUserSetId: null },
};

// name_asc is not here: it is ordered in memory (see findAllPublic).
const PUBLIC_SORT_ORDER: Record<Exclude<PublicSetSort, 'name_asc'>, Prisma.UserSetOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  coins_desc: [{ coins: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'asc' }],
};

// Case-insensitive name, then newest, then id: the same Name A–Z as the canonical page,
// independent of the database collation.
function comparePublicByName(
  a: { id: string; name: string; createdAt: Date },
  b: { id: string; name: string; createdAt: Date },
): number {
  const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  if (byName !== 0) return byName;
  const byDate = b.createdAt.getTime() - a.createdAt.getTime();
  if (byDate !== 0) return byDate;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Most owned coins first; ties by name, then id, so the suggestion is deterministic.
function compareSuggestions(a: SuggestedCanonicalSet, b: SuggestedCanonicalSet): number {
  if (a.ownedCount !== b.ownedCount) return b.ownedCount - a.ownedCount;
  const byName = a.name.localeCompare(b.name, 'en');
  if (byName !== 0) return byName;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** What an owned slot of GET /sets/:id/gaps says about the details: the number of copies and
 *  whether there is any detail. Price, currency and note themselves never leave the service. */
export interface GapSlotDetails {
  quantity: number;
  hasDetails: boolean;
}

/** One gap-view slot before counting: its own id/position, the coin exactly as it is returned,
 *  and the caller's Ownership row for that coin (null when the caller doesn't own it). `details`
 *  is set only by GET /sets/:id/gaps; the canonical gap view leaves it out. */
export interface GapSlotSource {
  id: string;
  position: number;
  coin: CatalogCoin;
  ownership: { grade: CoinGrade | null; details?: GapSlotDetails } | null;
}

/** The Ownership columns GET /sets/:id/gaps reads. Mocked rows may lack the newer ones. */
interface GapOwnershipRow {
  grade?: CoinGrade | null;
  quantity?: number | null;
  pricePaid?: unknown;
  note?: string | null;
}

function gapOwnershipWithDetails(row: GapOwnershipRow): NonNullable<GapSlotSource['ownership']> {
  const quantity = row.quantity ?? 1;
  const pricePaid = row.pricePaid === null || row.pricePaid === undefined ? null : String(row.pricePaid);
  const note = row.note ?? null;
  return {
    grade: row.grade ?? null,
    details: { quantity, hasDetails: hasOwnershipDetails({ quantity, pricePaid, note }) },
  };
}

/** Shared slot/count/percent rules for every gap view (GET /sets/:id/gaps and
 *  GET /sets/canonical/:id/gaps). Sources must already be sorted by position. `circulationOnly`
 *  is passed only for the set's owner: true leaves collector-only coins out of every number and
 *  marks their slots; undefined adds no key to the response. */
export function buildGapView(
  setId: string,
  minGrade: CoinGrade | null,
  sources: GapSlotSource[],
  circulationOnly?: boolean,
): GapViewResponse {
  // needsUpgrade/upgradeCount are present only when the set has a minGrade (shared GapSlot docs).
  const slots: GapSlot[] = sources.map((src) => {
    const owned = src.ownership !== null;
    const grade = src.ownership?.grade ?? null;
    const notCounted = isNotCounted(circulationOnly, src.coin);
    return {
      id: src.id,
      position: src.position,
      coin: src.coin,
      owned,
      grade,
      ...(minGrade !== null ? { needsUpgrade: !notCounted && owned && !meetsMinGrade(grade, minGrade) } : {}),
      ...(notCounted ? { notCounted: true as const } : {}),
      // Owned slots of GET /sets/:id/gaps only.
      ...(src.ownership?.details
        ? { quantity: src.ownership.details.quantity, hasDetails: src.ownership.details.hasDetails }
        : {}),
    };
  });
  // Grades never affect the counts or completion.
  const counted = slots.filter((s) => s.notCounted !== true);
  const totalCount = counted.length;
  const ownedCount = counted.filter((s) => s.owned).length;
  const completionPercent = totalCount === 0 ? 0 : Math.round((ownedCount / totalCount) * 100);

  return {
    setId,
    ownedCount,
    totalCount,
    completionPercent,
    minGrade,
    ...(minGrade !== null
      ? { upgradeCount: slots.filter((s) => s.needsUpgrade === true).length }
      : {}),
    ...(circulationOnly !== undefined ? { circulationOnly } : {}),
    ...(circulationOnly === true ? { notCountedCount: slots.length - totalCount } : {}),
    slots,
  };
}

@Injectable()
export class SetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: PublicCacheService,
  ) {}

  async findAllForUser(userId: string): Promise<UserSetListItem[]> {
    const rows = await this.prisma.userSet.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: {
        coins: {
          orderBy: { position: 'asc' },
          select: {
            coinId: true,
            coin: {
              select: {
                country: true,
                denomination: true,
                year: true,
                mintMark: true,
                variety: true,
                name: true,
                isKeyDate: true,
                collectorOnly: true,
                ownerships: { where: { userId }, select: { coinId: true } },
              },
            },
          },
        },
      },
    });

    return rows.map(({ coins, ...set }) => {
      const counted = coins.filter((slot) => !isNotCounted(set.circulationOnly, slot.coin));
      const firstUnowned = counted.find((slot) => slot.coin.ownerships.length === 0);
      return {
        ...set,
        ownedCount: counted.filter((slot) => slot.coin.ownerships.length > 0).length,
        totalCount: counted.length,
        firstMissing: firstUnowned ? getCoinName(firstUnowned.coin).title : null,
        ...(set.circulationOnly ? { notCountedCount: coins.length - counted.length } : {}),
      };
    });
  }

  async getSummary(userId: string): Promise<UserSetsSummaryResponse> {
    const [missingSlots, collectionCount, userSets, ownedChecklistCoins, checklists] =
      await Promise.all([
        this.prisma.userSetCoin.findMany({
          where: {
            userSet: { userId },
            coin: { ownerships: { none: { userId } } },
            // isNotCounted as a filter: each set's own switch decides.
            OR: [{ userSet: { circulationOnly: false } }, { coin: { collectorOnly: false } }],
          },
          select: { coinId: true },
        }),
        this.prisma.ownership.count({ where: { userId } }),
        this.prisma.userSet.findMany({
          where: { userId },
          select: { clonedFromCanonicalId: true },
        }),
        this.prisma.canonicalSetCoin.findMany({
          where: { coin: { ownerships: { some: { userId } } } },
          select: { canonicalSetId: true },
        }),
        this.findAllCanonical(),
      ]);

    // Deduped here, not in SQL: a coin missing from two of the caller's sets counts once.
    const uniqueMissingCount = new Set(missingSlots.map((slot) => slot.coinId)).size;

    const alreadyCloned = new Set(
      userSets
        .map((set) => set.clonedFromCanonicalId)
        .filter((id): id is string => id !== null),
    );

    // One row per distinct owned coin in a checklist (@@unique([canonicalSetId, coinId])).
    const ownedPerChecklist = new Map<string, number>();
    for (const row of ownedChecklistCoins) {
      ownedPerChecklist.set(row.canonicalSetId, (ownedPerChecklist.get(row.canonicalSetId) ?? 0) + 1);
    }

    let suggestedSet: SuggestedCanonicalSet | null = null;
    for (const checklist of checklists) {
      const owned = ownedPerChecklist.get(checklist.id) ?? 0;
      if (owned === 0 || alreadyCloned.has(checklist.id)) continue;
      const candidate: SuggestedCanonicalSet = {
        id: checklist.id,
        name: checklist.name,
        coinCount: checklist.coinCount,
        ownedCount: owned,
      };
      if (!suggestedSet || compareSuggestions(candidate, suggestedSet) < 0) {
        suggestedSet = candidate;
      }
    }

    return { uniqueMissingCount, collectionCount, suggestedSet };
  }

  /**
   * Combined want list across the caller's sets. Exactly three independent queries in one
   * round trip, whatever the number of sets; the ownership query is limited to coins in the
   * caller's sets through a relation filter instead of a dependent `coinId IN (...)` query.
   */
  async getWantList(userId: string): Promise<WantListResponse> {
    const [setCount, slots, ownerships] = await Promise.all([
      this.prisma.userSet.count({ where: { userId } }),
      this.prisma.userSetCoin.findMany({
        where: { userSet: { userId } },
        select: {
          coin: { select: CATALOG_COIN_SELECT },
          userSet: { select: { id: true, name: true, minGrade: true, circulationOnly: true } },
        },
      }),
      this.prisma.ownership.findMany({
        where: { userId, coin: { userSetCoins: { some: { userSet: { userId } } } } },
        select: { coinId: true, grade: true },
      }),
    ]);
    return buildWantList(setCount, slots, ownerships);
  }

  /**
   * The curated checklists the caller owns at least one coin of, with the newest set the caller
   * cloned from each. Exactly three independent reads in one round trip, whatever the number of
   * checklists; both user-scoped reads filter by `userId`. Called only by the import's Done step.
   */
  async getChecklistProgress(userId: string): Promise<ChecklistProgressItem[]> {
    const [ownedChecklistCoins, checklists, clonedSets] = await Promise.all([
      this.prisma.canonicalSetCoin.findMany({
        where: { coin: { ownerships: { some: { userId } } } },
        select: { canonicalSetId: true },
      }),
      this.findAllCanonical(),
      this.prisma.userSet.findMany({
        where: { userId, clonedFromCanonicalId: { not: null } },
        select: { id: true, clonedFromCanonicalId: true, createdAt: true },
      }),
    ]);
    return buildChecklistProgress(checklists, ownedChecklistCoins, clonedSets);
  }

  /** Which coins each of the caller's sets holds: ids only, one call whatever the number of sets.
   *  `coinIds` is always every coin; a set with circulationOnly on also lists the ones left out. */
  async getMemberships(userId: string): Promise<SetMembership[]> {
    const sets = await this.prisma.userSet.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        minGrade: true,
        circulationOnly: true,
        coins: { select: { coinId: true, coin: { select: { collectorOnly: true } } } },
      },
    });
    return sets.map(({ id, name, minGrade, circulationOnly, coins }) => ({
      id,
      name,
      minGrade,
      coinIds: coins.map((slot) => slot.coinId),
      ...(circulationOnly
        ? {
            notCountedCoinIds: coins
              .filter((slot) => isNotCounted(circulationOnly, slot.coin))
              .map((slot) => slot.coinId),
          }
        : {}),
    }));
  }

  async create(userId: string, dto: CreateSetDto): Promise<UserSetSummary> {
    if (!dto.cloneFrom) {
      const blank = await this.prisma.userSet.create({
        data: {
          userId,
          name: dto.name,
          clonedFromCanonicalId: null,
          clonedFromUserSetId: null,
        },
      });
      this.cache.invalidate('user-sets');
      return blank;
    }

    const { type, id } = dto.cloneFrom;

    const clone = await this.prisma.$transaction(async (tx) => {
      const sourceCoins =
        type === 'canonical'
          ? await tx.canonicalSetCoin.findMany({ where: { canonicalSetId: id } })
          : await tx.userSetCoin.findMany({ where: { userSetId: id } });

      const created = await tx.userSet.create({
        data: {
          userId,
          name: dto.name,
          clonedFromCanonicalId: type === 'canonical' ? id : null,
          clonedFromUserSetId: type === 'user' ? id : null,
        },
      });

      if (sourceCoins.length > 0) {
        await tx.userSetCoin.createMany({
          data: sourceCoins.map((coin) => ({
            userSetId: created.id,
            coinId: coin.coinId,
            position: coin.position,
          })),
        });
      }

      return created;
    });
    this.cache.invalidate('user-sets');
    return clone;
  }

  async update(userId: string, id: string, dto: UpdateSetDto): Promise<UserSetSummary> {
    // Empty body: 400 before any Prisma call (the DTO allows {}; at least one key is required).
    if (
      dto.name === undefined &&
      dto.minGrade === undefined &&
      dto.circulationOnly === undefined &&
      dto.shareProgress === undefined
    ) {
      throw new BadRequestException('Send name, minGrade, circulationOnly and/or shareProgress');
    }
    await this.getOwnedSetOrThrow(userId, id);
    const updated = await this.prisma.userSet.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.minGrade !== undefined ? { minGrade: dto.minGrade } : {}),
        ...(dto.circulationOnly !== undefined ? { circulationOnly: dto.circulationOnly } : {}),
        ...(dto.shareProgress !== undefined ? { shareProgress: dto.shareProgress } : {}),
      },
    });
    this.cache.invalidate('user-sets');
    if (dto.shareProgress !== undefined) this.cache.invalidate('shared-sets');
    return updated;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.getOwnedSetOrThrow(userId, id);
    await this.prisma.userSet.delete({ where: { id } });
    // Also changes the origin of its clones (SetNull), so every public set entry goes.
    this.cache.invalidate('user-sets');
  }

  async patchCoins(
    userId: string,
    id: string,
    dto: PatchSetCoinsDto,
  ): Promise<UserSetCoinSummary[]> {
    const set = await this.getOwnedSetOrThrow(userId, id);

    const toAdd = dto.add ? [...new Set(dto.add)] : [];
    const toRemove = dto.remove ?? [];

    if (toAdd.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        const maxPositionResult = await tx.userSetCoin.aggregate({
          where: { userSetId: id },
          _max: { position: true },
        });
        const nextPosition = (maxPositionResult._max.position ?? 0) + 1;

        await tx.userSetCoin.createMany({
          data: toAdd.map((coinId, index) => ({
            userSetId: id,
            coinId,
            position: nextPosition + index,
          })),
          skipDuplicates: true,
        });

        // Adding a coin by hand undoes an earlier "not in this set" choice.
        await tx.userSetDismissedCoin.deleteMany({
          where: { userSetId: id, coinId: { in: toAdd } },
        });
      });
    }

    if (toRemove.length > 0) {
      if (hasSource(set)) {
        // A coin removed on purpose from a clone is recorded, so it never comes back as "new".
        await this.prisma.$transaction(async (tx) => {
          const present = await tx.userSetCoin.findMany({
            where: { userSetId: id, coinId: { in: toRemove } },
            select: { coinId: true },
          });
          await tx.userSetCoin.deleteMany({
            where: { userSetId: id, coinId: { in: toRemove } },
          });
          if (present.length > 0) {
            await tx.userSetDismissedCoin.createMany({
              data: present.map(({ coinId }) => ({ userSetId: id, coinId })),
              skipDuplicates: true,
            });
          }
        });
      } else {
        await this.prisma.userSetCoin.deleteMany({
          where: { userSetId: id, coinId: { in: toRemove } },
        });
      }
    }

    if (toAdd.length > 0 || toRemove.length > 0) this.cache.invalidate('user-sets');

    return this.prisma.userSetCoin.findMany({
      where: { userSetId: id },
      orderBy: { position: 'asc' },
    });
  }

  async getSourceUpdates(userId: string, id: string): Promise<SetSourceUpdates> {
    const set = await this.getOwnedSetOrThrow(userId, id);
    return this.findSourceUpdates(this.prisma, userId, id, set);
  }

  async applySourceUpdates(
    userId: string,
    id: string,
    dto: ApplySourceUpdatesDto,
  ): Promise<SetSourceUpdates> {
    const add = [...new Set(dto.add ?? [])];
    const dismiss = [...new Set(dto.dismiss ?? [])];
    if (add.length === 0 && dismiss.length === 0) {
      throw new BadRequestException('Send add and/or dismiss');
    }
    const dismissIds = new Set(dismiss);
    if (add.some((coinId) => dismissIds.has(coinId))) {
      throw new BadRequestException('A coin can’t be both added and dismissed');
    }

    const set = await this.getOwnedSetOrThrow(userId, id);

    const result = await this.prisma.$transaction(async (tx) => {
      const current = await this.findSourceUpdates(tx, userId, id, set);
      const offered = new Set(current.coins.map((coin) => coin.id));
      if ([...add, ...dismiss].some((coinId) => !offered.has(coinId))) {
        throw new BadRequestException(
          'Only coins newly added to this set’s source can be added or dismissed',
        );
      }

      if (add.length > 0) {
        const addIds = new Set(add);
        const maxPositionResult = await tx.userSetCoin.aggregate({
          where: { userSetId: id },
          _max: { position: true },
        });
        const nextPosition = (maxPositionResult._max.position ?? 0) + 1;
        // Source order, whatever order the ids were sent in.
        await tx.userSetCoin.createMany({
          data: current.coins
            .filter((coin) => addIds.has(coin.id))
            .map((coin, index) => ({ userSetId: id, coinId: coin.id, position: nextPosition + index })),
          skipDuplicates: true,
        });
      }

      if (dismiss.length > 0) {
        await tx.userSetDismissedCoin.createMany({
          data: current.coins
            .filter((coin) => dismissIds.has(coin.id))
            .map((coin) => ({ userSetId: id, coinId: coin.id })),
          skipDuplicates: true,
        });
      }

      return this.findSourceUpdates(tx, userId, id, set);
    });
    this.cache.invalidate('user-sets');
    return result;
  }

  /** `cacheable` only from the anonymous public route; the signed-in summaries read it fresh. */
  async findAllCanonical(cacheable = false): Promise<CanonicalSetSummary[]> {
    if (cacheable) {
      return this.cache.remember('sets:canonical:list', ['checklists'], () => this.queryAllCanonical());
    }
    return this.queryAllCanonical();
  }

  private async queryAllCanonical(): Promise<CanonicalSetSummary[]> {
    const rows = await this.prisma.canonicalSet.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { coins: true } } },
    });
    return rows.map(({ _count, ...set }) => ({ ...set, coinCount: _count.coins }));
  }

  // Cached without `melt`: melt and its `stale` flag are computed per request from the prices
  // in memory, so a cached set never shows an old price.
  async findCanonicalById(id: string, cacheable = false): Promise<CanonicalSetDetail> {
    if (cacheable) {
      const set = await this.cache.remember(`sets:canonical:${id}`, ['checklists', 'coins'], () =>
        this.queryCanonicalById(id),
      );
      return this.withCachedMelt(set);
    }
    return this.withMelt(await this.queryCanonicalById(id));
  }

  // Public, unauthenticated: coins use CATALOG_COIN_SELECT, never the full row, so a set never
  // shows a coin's submitter id, rejection reason or submission source.
  private async queryCanonicalById(id: string) {
    const set = await this.prisma.canonicalSet.findUnique({
      where: { id },
      include: { coins: { orderBy: { position: 'asc' }, include: { coin: { select: CATALOG_COIN_SELECT } } } },
    });
    if (!set) {
      throw new NotFoundException('Checklist not found');
    }
    return set;
  }

  async findAllPublic(query: FindPublicSetsQueryDto, cacheable = false): Promise<PublicSetsResponse> {
    if (cacheable) {
      return this.cache.remember(publicSetsCacheKey(query), ['user-sets'], () => this.queryAllPublic(query));
    }
    return this.queryAllPublic(query);
  }

  private async queryAllPublic(query: FindPublicSetsQueryDto): Promise<PublicSetsResponse> {
    const page = query.page;
    const limit = Math.min(query.limit, MAX_LIMIT);
    const q = (query.q ?? '').trim();
    const sort = query.sort ?? DEFAULT_PUBLIC_SET_SORT;
    const where: Prisma.UserSetWhereInput = {
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
      ...(query.origin ? PUBLIC_ORIGIN_WHERE[query.origin] : {}),
    };
    const include = { _count: { select: { coins: true } } } satisfies Prisma.UserSetInclude;

    const loadRows = async () => {
      if (sort !== 'name_asc') {
        return this.prisma.userSet.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: PUBLIC_SORT_ORDER[sort],
          include,
        });
      }
      // Decision D2: order every match in memory, then fetch only the page by id.
      const keys = await this.prisma.userSet.findMany({
        where,
        select: { id: true, name: true, createdAt: true },
      });
      const pageIds = [...keys]
        .sort(comparePublicByName)
        .slice((page - 1) * limit, page * limit)
        .map((key) => key.id);
      if (pageIds.length === 0) return [];
      const found = await this.prisma.userSet.findMany({ where: { id: { in: pageIds } }, include });
      const byId = new Map(found.map((row) => [row.id, row]));
      return pageIds.flatMap((id) => {
        const row = byId.get(id);
        return row ? [row] : [];
      });
    };

    const [rows, total, all, checklist, collector, blank] = await Promise.all([
      loadRows(),
      this.prisma.userSet.count({ where }),
      this.prisma.userSet.count(),
      this.prisma.userSet.count({ where: PUBLIC_ORIGIN_WHERE.checklist }),
      this.prisma.userSet.count({ where: PUBLIC_ORIGIN_WHERE.collector }),
      this.prisma.userSet.count({ where: PUBLIC_ORIGIN_WHERE.blank }),
    ]);

    const items = rows.map(({ _count, ...set }) => ({
      ...withoutShareProgress(withoutCirculationOnly(set)),
      coinCount: _count.coins,
    }));
    return { items, page, limit, total, counts: { all, checklist, collector, blank } };
  }

  async findPublicById(id: string, cacheable = false): Promise<UserSetDetail> {
    if (cacheable) {
      const set = await this.cache.remember(`sets:public:${id}`, ['user-sets', 'coins'], () =>
        this.queryPublicById(id),
      );
      return this.withCachedMelt(set);
    }
    return this.withMelt(await this.queryPublicById(id));
  }

  // Public, unauthenticated: see queryCanonicalById. A user set can hold its owner's pending or
  // rejected submission, so this one matters most.
  private async queryPublicById(id: string) {
    const set = await this.prisma.userSet.findUnique({
      where: { id },
      include: { coins: { orderBy: { position: 'asc' }, include: { coin: { select: CATALOG_COIN_SELECT } } } },
    });
    if (!set) {
      throw new NotFoundException('Set not found');
    }
    return withoutShareProgress(withoutCirculationOnly(set));
  }

  /**
   * The owner's progress on a set whose owner shares it. "Not shared" and "no such set" are the
   * same 404. Progress is never cached: only the ids of the shared sets are, so a visit to any
   * other set runs no query. A stale id can't expose anything, because the query below checks
   * `shareProgress` again on every request.
   */
  async getPublicProgress(id: string, cacheable = false): Promise<SharedSetProgress> {
    if (cacheable && this.cache.enabled) {
      const sharedIds = await this.cache.rememberPinned('sets:shared-ids', ['shared-sets'], () =>
        this.querySharedSetIds(),
      );
      if (!sharedIds.has(id)) throw new NotFoundException(PROGRESS_NOT_FOUND);
    }

    // Narrow on purpose: a field that is never loaded can't leak.
    const set = await this.prisma.userSet.findFirst({
      where: { id, shareProgress: true },
      select: {
        circulationOnly: true,
        coins: {
          orderBy: { position: 'asc' },
          select: {
            coinId: true,
            coin: {
              select: {
                collectorOnly: true,
                // Only the set owner's rows, and only whether one exists.
                ownerships: { where: { user: { userSets: { some: { id } } } }, select: { coinId: true } },
              },
            },
          },
        },
      },
    });
    if (!set) throw new NotFoundException(PROGRESS_NOT_FOUND);

    return buildSharedProgress(
      set.circulationOnly,
      set.coins.map(({ coinId, coin }) => ({ coinId, coin, owned: coin.ownerships.length > 0 })),
    );
  }

  private async querySharedSetIds(): Promise<ReadonlySet<string>> {
    const sets = await this.prisma.userSet.findMany({ where: { shareProgress: true }, select: { id: true } });
    return new Set(sets.map((set) => set.id));
  }

  async getGaps(callerId: string, setId: string): Promise<GapViewResponse> {
    const set = await this.prisma.userSet.findUnique({
      where: { id: setId },
      select: {
        id: true,
        userId: true,
        minGrade: true,
        circulationOnly: true,
        shareProgress: true,
        coins: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            position: true,
            coin: {
              select: {
                ...CATALOG_COIN_SELECT,
                // pricePaid and note only decide hasDetails; they are never returned.
                ownerships: {
                  where: { userId: callerId },
                  select: { grade: true, quantity: true, pricePaid: true, note: true },
                },
              },
            },
          },
        },
      },
    });
    if (!set) {
      throw new NotFoundException('Set not found');
    }

    const isOwner = set.userId === callerId;
    const { coins } = await this.withMelt(set);
    const view = buildGapView(
      setId,
      set.minGrade,
      coins.map(({ id, position, coin: { ownerships, ...coin } }) => ({
        id,
        position,
        coin,
        ownership: ownerships[0] ? gapOwnershipWithDetails(ownerships[0]) : null,
      })),
      // The owner's private setting: anyone else sees every coin counted and no switch.
      isOwner ? set.circulationOnly : undefined,
    );
    return isOwner ? { ...view, shareProgress: set.shareProgress } : view;
  }

  async getCanonicalGaps(callerId: string, checklistId: string): Promise<GapViewResponse> {
    const set = await this.prisma.canonicalSet.findUnique({
      where: { id: checklistId },
      select: {
        id: true,
        coins: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            position: true,
            coin: {
              select: {
                ...CATALOG_COIN_SELECT,
                ownerships: { where: { userId: callerId }, select: { grade: true } },
              },
            },
          },
        },
      },
    });
    if (!set) {
      throw new NotFoundException('Checklist not found');
    }

    const { coins } = await this.withMelt(set);
    // Checklists have no minGrade, so the view carries no upgrade fields.
    return buildGapView(
      checklistId,
      null,
      coins.map(({ id, position, coin: { ownerships, ...coin } }) => ({
        id,
        position,
        coin,
        ownership: ownerships[0] ?? null,
      })),
    );
  }

  /** The set with `melt` on its silver and gold coins; the same object when it has none. */
  private async withMelt<C extends MeltCoinFields, S extends { coin: C }, T extends { coins: S[] }>(
    set: T & { coins: S[] },
  ) {
    const addMelt = await createMeltAdder(
      this.prisma,
      set.coins.map((slot) => slot.coin),
    );
    if (!addMelt) return set;
    return { ...set, coins: set.coins.map((slot) => ({ ...slot, coin: addMelt(slot.coin) })) };
  }

  /** Like withMelt, with the spot prices kept in memory; never changes the cached set itself. */
  private async withCachedMelt<C extends MeltCoinFields, S extends { coin: C }, T extends { coins: S[] }>(
    set: T & { coins: S[] },
  ) {
    if (!hasPreciousContent(set.coins.map((slot) => slot.coin))) return set;
    const addMelt = meltAdderFor(await this.cache.latestSpotPrices());
    return { ...set, coins: set.coins.map((slot) => ({ ...slot, coin: addMelt(slot.coin) })) };
  }

  /**
   * Coins in the set's source that are not in the set, not dismissed for it, and approved or
   * the caller's own pending submission, in the source's order. Computed on every call; nothing
   * is stored. No source (blank set, or the source was deleted) → `{ source: null, coins: [] }`.
   */
  private async findSourceUpdates(
    db: PrismaReader,
    callerId: string,
    setId: string,
    set: Pick<UserSet, 'clonedFromCanonicalId' | 'clonedFromUserSetId'>,
  ): Promise<SetSourceUpdates> {
    const coinFilter: Prisma.CoinWhereInput = {
      userSetCoins: { none: { userSetId: setId } },
      userSetDismissals: { none: { userSetId: setId } },
      OR: [{ status: 'approved' }, { status: 'pending', submittedByUserId: callerId }],
    };

    if (set.clonedFromCanonicalId != null) {
      const source = await db.canonicalSet.findUnique({
        where: { id: set.clonedFromCanonicalId },
        select: { id: true, name: true },
      });
      if (!source) return { source: null, coins: [] };
      const rows = await db.canonicalSetCoin.findMany({
        where: { canonicalSetId: set.clonedFromCanonicalId, coin: coinFilter },
        orderBy: { position: 'asc' },
        select: { coin: { select: CATALOG_COIN_SELECT } },
      });
      return {
        source: { type: 'canonical', id: source.id, name: source.name },
        coins: rows.map((row) => row.coin),
      };
    }

    if (set.clonedFromUserSetId != null) {
      const source = await db.userSet.findUnique({
        where: { id: set.clonedFromUserSetId },
        select: { id: true, name: true },
      });
      if (!source) return { source: null, coins: [] };
      const rows = await db.userSetCoin.findMany({
        where: { userSetId: set.clonedFromUserSetId, coin: coinFilter },
        orderBy: { position: 'asc' },
        select: { coin: { select: CATALOG_COIN_SELECT } },
      });
      return {
        source: { type: 'user', id: source.id, name: source.name },
        coins: rows.map((row) => row.coin),
      };
    }

    return { source: null, coins: [] };
  }

  private async getOwnedSetOrThrow(userId: string, id: string): Promise<UserSet> {
    const set = await this.prisma.userSet.findUnique({ where: { id } });
    if (!set) {
      throw new NotFoundException('Set not found');
    }
    if (set.userId !== userId) {
      throw new ForbiddenException('You do not own this set');
    }
    return set;
  }
}
