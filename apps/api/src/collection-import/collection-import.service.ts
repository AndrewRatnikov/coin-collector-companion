import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  COIN_GRADES,
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_ROWS,
  MAX_PENDING_PER_USER,
  type CoinGrade,
  type ImportConfirmDetails,
  type ImportConfirmGrade,
  type ImportConfirmResponse,
  type ImportConfirmSubmission,
  type ImportDetailValues,
  type ImportPreviewResponse,
  type ImportSkippedSubmission,
} from '@coin-collector/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { importSourceOf, parseMappingField, suggestMapping } from './column-mapping';
import { CsvImportError, decodeCsvBuffer, parseCsv } from './csv-parser';
import { collectDetailWarnings } from './import-details';
import { collectGradeWarnings } from './import-grades';
import { matchRows, summarizeRows } from './import-matcher';
import { collapseSubmissions, resolveSubmission } from './import-submissions';

// Coins a user may import or match: every approved coin plus the caller's own pending coins.
// Another user's pending coin and every rejected coin stay invisible.
function approvedOrOwnPending(userId: string): Prisma.CoinWhereInput[] {
  return [{ status: 'approved' }, { status: 'pending', submittedByUserId: userId }];
}

const NONE_SUBMITTED = { submitted: 0, ownedExisting: 0, skipped: [] };

// A transaction that writes details (or submissions) may take longer than Prisma's 5 s default.
const LONG_TRANSACTION = { timeout: 20_000 };

type TransactionClient = Prisma.TransactionClient;

// One coin's detail values as written; null = leave the stored value.
interface DetailRow {
  coinId: string;
  quantity: number | null;
  pricePaid: string | null;
  currency: string | null;
  note: string | null;
}

const present = <T>(value: T | null | undefined): value is T => value !== undefined && value !== null;

// A price and its currency are one value: both or neither (null counts as absent).
function priceIsPaired(values: ImportDetailValues): boolean {
  return present(values.pricePaid) === present(values.currency);
}

// Field by field, a value already in `row` wins over one from `values` (price with its currency).
function fillDetailRow(row: DetailRow, values: ImportDetailValues): void {
  if (row.quantity === null && present(values.quantity)) row.quantity = values.quantity;
  if (row.pricePaid === null && present(values.pricePaid) && present(values.currency)) {
    row.pricePaid = values.pricePaid;
    row.currency = values.currency;
  }
  if (row.note === null && present(values.note) && values.note !== '') row.note = values.note;
}

function emptyDetailRow(coinId: string): DetailRow {
  return { coinId, quantity: null, pricePaid: null, currency: null, note: null };
}

function hasAnyDetail(row: DetailRow): boolean {
  return row.quantity !== null || row.pricePaid !== null || row.note !== null;
}

// All coins' details in ONE statement: thousands of separate updates would exceed the
// transaction timeout. Values travel as one JSON parameter, never inside the SQL text. Absent
// values keep the stored ones (overwrite, never clear); a currency only changes with its price.
async function writeDetails(tx: TransactionClient, userId: string, rows: readonly DetailRow[]): Promise<void> {
  if (rows.length === 0) return;
  const json = JSON.stringify(rows);
  await tx.$executeRaw`UPDATE "Ownership" AS o SET "quantity" = COALESCE(v."quantity", o."quantity"), "pricePaid" = COALESCE(v."pricePaid", o."pricePaid"), "currency" = CASE WHEN v."pricePaid" IS NULL THEN o."currency" ELSE v."currency" END, "note" = COALESCE(v."note", o."note") FROM jsonb_to_recordset(${json}::jsonb) AS v("coinId" text, "quantity" int, "pricePaid" numeric(12,2), "currency" text, "note" text) WHERE o."userId" = ${userId} AND o."coinId" = v."coinId"`;
}

// The subset of a multer memory-storage file this service needs (@types/multer isn't installed).
export interface UploadedCsvFile {
  buffer: Buffer;
  size: number;
  originalname: string;
  mimetype: string;
}

@Injectable()
export class CollectionImportService {
  constructor(private readonly prisma: PrismaService) {}

  // Read-only: parses and matches the upload in memory. Nothing is written.
  async preview(
    userId: string,
    file: UploadedCsvFile | undefined,
    mappingRaw: string | undefined,
    sourceRaw?: string,
  ): Promise<ImportPreviewResponse> {
    if (!file) {
      throw new BadRequestException('IMPORT_FILE_REQUIRED');
    }
    if (file.size > IMPORT_MAX_FILE_BYTES) {
      throw new PayloadTooLargeException('IMPORT_FILE_TOO_LARGE');
    }

    let parsed: ReturnType<typeof parseCsv>;
    let mapping: ReturnType<typeof suggestMapping>;
    try {
      parsed = parseCsv(decodeCsvBuffer(file.buffer), { maxRows: IMPORT_MAX_ROWS });
      mapping =
        parseMappingField(mappingRaw, parsed.headers.length) ??
        suggestMapping(parsed.headers, importSourceOf(sourceRaw));
    } catch (error) {
      if (error instanceof CsvImportError) {
        throw new BadRequestException(error.code);
      }
      throw error;
    }

    const [catalog, owned] = await Promise.all([
      this.prisma.coin.findMany({
        where: { OR: approvedOrOwnPending(userId) },
        select: CATALOG_COIN_SELECT,
      }),
      this.prisma.ownership.findMany({ where: { userId }, select: { coinId: true } }),
    ]);

    const rows = matchRows({
      rows: parsed.rows,
      mapping,
      catalog,
      ownedCoinIds: new Set(owned.map((o) => o.coinId)),
    });

    return {
      headers: parsed.headers,
      delimiter: parsed.delimiter,
      mapping,
      rows,
      summary: summarizeRows(rows),
      warnings: [
        ...collectGradeWarnings(parsed.rows, mapping),
        ...collectDetailWarnings(parsed.rows, mapping),
      ],
    };
  }

  // The import's only write: Ownership rows for approved (or the caller's own pending) coins,
  // idempotent via skipDuplicates, then the grades it was sent. Coins without an entry in `grades`
  // keep their current grade. `details` sets copies, price with currency and note per coin
  // (absent values are left as stored; nothing is ever cleared). With `submissions`, see
  // confirmWithSubmissions.
  async confirm(
    userId: string,
    coinIds: string[],
    grades: ImportConfirmGrade[] = [],
    submissions: ImportConfirmSubmission[] = [],
    details: ImportConfirmDetails[] = [],
  ): Promise<ImportConfirmResponse> {
    const unique = [...new Set(coinIds)];

    // Every graded coin must be one of the confirmed coins, at most once. Checked before any query.
    const requestedIds = new Set(unique);
    const gradedIds = new Set<string>();
    for (const { coinId } of grades) {
      if (!requestedIds.has(coinId) || gradedIds.has(coinId)) {
        throw new BadRequestException('IMPORT_INVALID_GRADES');
      }
      gradedIds.add(coinId);
    }

    // Same for details, and a price always comes with its currency. Checked before any query.
    const detailIds = new Set<string>();
    for (const entry of details) {
      if (!requestedIds.has(entry.coinId) || detailIds.has(entry.coinId) || !priceIsPaired(entry)) {
        throw new BadRequestException('IMPORT_INVALID_DETAILS');
      }
      detailIds.add(entry.coinId);
    }
    if (!submissions.every(priceIsPaired)) {
      throw new BadRequestException('IMPORT_INVALID_DETAILS');
    }

    if (submissions.length > 0) {
      return this.confirmWithSubmissions(userId, unique, grades, submissions, details);
    }

    const found = await this.prisma.coin.findMany({
      where: { id: { in: unique }, OR: approvedOrOwnPending(userId) },
      select: { id: true },
    });
    if (found.length < unique.length) {
      throw new BadRequestException('IMPORT_UNKNOWN_COIN');
    }

    const data = unique.map((coinId) => ({ userId, coinId }));
    const detailRows = details
      .map((entry) => {
        const row = emptyDetailRow(entry.coinId);
        fillDetailRow(row, entry);
        return row;
      })
      .filter(hasAnyDetail);

    if (grades.length === 0 && detailRows.length === 0) {
      const { count } = await this.prisma.ownership.createMany({ data, skipDuplicates: true });
      return {
        requested: unique.length,
        created: count,
        alreadyOwned: unique.length - count,
        ...NONE_SUBMITTED,
      };
    }

    const write = async (tx: TransactionClient): Promise<number> => {
      const created = await tx.ownership.createMany({ data, skipDuplicates: true });
      // One updateMany per grade (at most COIN_GRADES.length), only for the coins sent with it.
      for (const grade of COIN_GRADES) {
        const ids = grades.filter((entry) => entry.grade === grade).map((entry) => entry.coinId);
        if (ids.length > 0) {
          await tx.ownership.updateMany({
            where: { userId, coinId: { in: ids } },
            data: { grade },
          });
        }
      }
      await writeDetails(tx, userId, detailRows);
      return created.count;
    };
    const count =
      detailRows.length > 0
        ? await this.prisma.$transaction(write, LONG_TRANSACTION)
        : await this.prisma.$transaction(write);

    return {
      requested: unique.length,
      created: count,
      alreadyOwned: unique.length - count,
      ...NONE_SUBMITTED,
    };
  }

  // Confirm with submissions: one transaction that serialises this user's confirms, checks the
  // pending cap before any write, creates the new pending import coins (identity facts only) and
  // marks everything owned. A natural-key race (P2002) becomes 409; nothing is written then.
  private async confirmWithSubmissions(
    userId: string,
    unique: string[],
    grades: ImportConfirmGrade[],
    submissions: ImportConfirmSubmission[],
    details: ImportConfirmDetails[],
  ): Promise<ImportConfirmResponse> {
    const kept = collapseSubmissions(submissions);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Released at commit or rollback; only this user's confirms with submissions wait.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;

          if (unique.length > 0) {
            const found = await tx.coin.findMany({
              where: { id: { in: unique }, OR: approvedOrOwnPending(userId) },
              select: { id: true },
            });
            if (found.length < unique.length) {
              throw new BadRequestException('IMPORT_UNKNOWN_COIN');
            }
          }

          // submittedByUserId is only compared in memory, never returned.
          const existing = await tx.coin.findMany({
            where: {
              OR: kept.map((s) => ({
                country: { equals: s.country, mode: 'insensitive' as const },
                denomination: { equals: s.denomination, mode: 'insensitive' as const },
                year: s.year,
                mintMark: s.mintMark,
                variety: s.variety,
              })),
            },
            select: {
              id: true,
              country: true,
              denomination: true,
              year: true,
              mintMark: true,
              variety: true,
              status: true,
              submittedByUserId: true,
            },
          });

          const now = new Date();
          const toCreate: Prisma.CoinCreateManyInput[] = [];
          const reusedIds = new Set<string>(); // approved or own pending coins that existed
          const createdIds = new Set<string>();
          const approvedIds = new Set<string>();
          const skipped: ImportSkippedSubmission[] = [];
          const coinBySubmission: Array<{
            coinId: string;
            grade: CoinGrade | undefined;
            sub: ImportConfirmSubmission;
          }> = [];

          for (const sub of kept) {
            const resolution = resolveSubmission(sub, existing, userId);
            if (resolution.kind === 'skip') {
              skipped.push({ line: sub.line, reason: 'already_submitted' });
              continue;
            }
            let coinId: string;
            if (resolution.kind === 'reuse') {
              coinId = resolution.coinId;
              reusedIds.add(coinId);
              if (resolution.status === 'approved') approvedIds.add(coinId);
            } else {
              coinId = randomUUID();
              createdIds.add(coinId);
              toCreate.push({
                id: coinId,
                country: sub.country,
                denomination: sub.denomination,
                year: sub.year,
                mintMark: sub.mintMark,
                variety: sub.variety,
                name: `${sub.country} ${sub.denomination}`,
                status: 'pending',
                submittedByUserId: userId,
                submittedAt: now,
                submissionSource: 'import',
              });
            }
            coinBySubmission.push({ coinId, grade: sub.grade, sub });
          }

          // The cap counts only coins this request creates; checked before any write.
          const pending = await tx.coin.count({
            where: { submittedByUserId: userId, status: 'pending' },
          });
          if (pending + toCreate.length > MAX_PENDING_PER_USER) {
            throw new BadRequestException('IMPORT_TOO_MANY_PENDING');
          }

          if (toCreate.length > 0) {
            await tx.coin.createMany({ data: toCreate });
          }

          // coinIds first, then submission coins not already among them (first line wins).
          const requested = new Set(unique);
          const submissionIds: string[] = [];
          for (const { coinId } of coinBySubmission) {
            if (!requested.has(coinId) && !submissionIds.includes(coinId)) {
              submissionIds.push(coinId);
            }
          }
          const allIds = [...unique, ...submissionIds];

          const ownedBefore = new Set<string>();
          const existedBefore = allIds.filter((id) => !createdIds.has(id));
          if (existedBefore.length > 0) {
            const owned = await tx.ownership.findMany({
              where: { userId, coinId: { in: existedBefore } },
              select: { coinId: true },
            });
            for (const { coinId } of owned) ownedBefore.add(coinId);
          }
          if (allIds.length > 0) {
            await tx.ownership.createMany({
              data: allIds.map((coinId) => ({ userId, coinId })),
              skipDuplicates: true,
            });
          }

          // A `grades` entry wins; among submissions reaching one coin, the first line wins.
          const gradeByCoin = new Map<string, CoinGrade>();
          for (const { coinId, grade } of grades) gradeByCoin.set(coinId, grade);
          for (const { coinId, grade } of coinBySubmission) {
            if (grade !== undefined && !gradeByCoin.has(coinId)) gradeByCoin.set(coinId, grade);
          }
          for (const grade of COIN_GRADES) {
            const ids = [...gradeByCoin].filter(([, g]) => g === grade).map(([coinId]) => coinId);
            if (ids.length > 0) {
              await tx.ownership.updateMany({
                where: { userId, coinId: { in: ids } },
                data: { grade },
              });
            }
          }

          // A `details` entry wins field by field; then the submissions, first line first. The
          // values go on the caller's ownership row only, never on the coin.
          const detailByCoin = new Map<string, DetailRow>();
          const rowFor = (coinId: string): DetailRow => {
            let row = detailByCoin.get(coinId);
            if (row === undefined) {
              row = emptyDetailRow(coinId);
              detailByCoin.set(coinId, row);
            }
            return row;
          };
          for (const entry of details) fillDetailRow(rowFor(entry.coinId), entry);
          for (const { coinId, sub } of coinBySubmission) fillDetailRow(rowFor(coinId), sub);
          await writeDetails(tx, userId, [...detailByCoin.values()].filter(hasAnyDetail));

          const notOwned = (id: string): boolean => !ownedBefore.has(id);
          return {
            requested: unique.length,
            created: unique.filter(notOwned).length,
            alreadyOwned: allIds.filter((id) => ownedBefore.has(id)).length,
            submitted: submissionIds.filter(
              (id) =>
                notOwned(id) && (createdIds.has(id) || (reusedIds.has(id) && !approvedIds.has(id))),
            ).length,
            ownedExisting: submissionIds.filter((id) => notOwned(id) && approvedIds.has(id)).length,
            skipped,
          };
        },
        LONG_TRANSACTION,
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A coin with this natural key already exists');
      }
      throw error;
    }
  }
}
