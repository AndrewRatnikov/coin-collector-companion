import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DATA_REPORT_LIMITS,
  dataReportShownValue,
  type AdminDataReport,
  type AdminDataReportsOpenCount,
  type AdminDataReportsResponse,
  type MyDataReport,
} from '@coin-collector/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDataReportDto } from './dto/create-data-report.dto';
import { FindAdminReportsQueryDto } from './dto/find-admin-reports-query.dto';
import { ResolveDataReportDto } from './dto/resolve-data-report.dto';
import { groupReportsByCoin, toAdminDataReport } from './report-groups';

const OPEN_REPORT_EXISTS_MESSAGE = 'You already have an open report for this coin and category';
const ALREADY_RESOLVED_MESSAGE = 'This report has already been resolved';
const ALREADY_OPEN_MESSAGE = 'This report is already open';
const REOPEN_COLLISION_MESSAGE = 'The reporter already has an open report for this coin and category';

// The coin fields getCoinName needs (DataReportCoinRef).
const COIN_REF_SELECT = {
  id: true,
  country: true,
  denomination: true,
  year: true,
  mintMark: true,
  variety: true,
  name: true,
} satisfies Prisma.CoinSelect;

// The reporter's view. Never the reporter or resolver ids.
const MY_REPORT_SELECT = {
  id: true,
  coinId: true,
  category: true,
  suggestedValue: true,
  shownValue: true,
  sourceUrl: true,
  note: true,
  status: true,
  reply: true,
  createdAt: true,
  resolvedAt: true,
  coin: { select: COIN_REF_SELECT },
} satisfies Prisma.DataReportSelect;

// Admin-only read. The image URL and submitter columns are read only to derive the photo and
// userSubmitted booleans in report-groups.ts; they never reach a response.
const ADMIN_REPORT_SELECT = {
  id: true,
  category: true,
  suggestedValue: true,
  shownValue: true,
  sourceUrl: true,
  note: true,
  status: true,
  reply: true,
  createdAt: true,
  resolvedAt: true,
  user: { select: { email: true } },
  coin: {
    select: {
      ...COIN_REF_SELECT,
      mintage: true,
      isKeyDate: true,
      diameterMm: true,
      weightG: true,
      thicknessMm: true,
      material: true,
      obverseImageUrl: true,
      reverseImageUrl: true,
      combinedImageUrl: true,
      submittedByUserId: true,
    },
  },
} satisfies Prisma.DataReportSelect;

type MyReportRow = Prisma.DataReportGetPayload<{ select: typeof MY_REPORT_SELECT }>;

function toMyDataReport(row: MyReportRow): MyDataReport {
  return {
    id: row.id,
    coinId: row.coinId,
    coin: {
      id: row.coin.id,
      country: row.coin.country,
      denomination: row.coin.denomination,
      year: row.coin.year,
      mintMark: row.coin.mintMark,
      variety: row.coin.variety,
      name: row.coin.name,
    },
    category: row.category,
    suggestedValue: row.suggestedValue,
    shownValue: row.shownValue,
    sourceUrl: row.sourceUrl,
    note: row.note,
    status: row.status,
    reply: row.reply,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}

function isKnownError(err: unknown, ...codes: string[]): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && codes.includes(err.code);
}

// Nothing here writes to a Coin (R1), and nothing logs a report's note, link, values or reply.
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, coinId: string, dto: CreateDataReportDto): Promise<MyDataReport> {
    const coin = await this.prisma.coin.findUnique({
      where: { id: coinId },
      select: {
        status: true,
        mintage: true,
        isKeyDate: true,
        year: true,
        mintMark: true,
        variety: true,
        diameterMm: true,
        weightG: true,
        thicknessMm: true,
        material: true,
      },
    });
    if (!coin || coin.status !== 'approved') {
      throw new NotFoundException('Coin not found');
    }

    const { category } = dto;
    const existing = await this.prisma.dataReport.findFirst({
      where: { userId, coinId, category, status: 'open' },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(OPEN_REPORT_EXISTS_MESSAGE);
    }

    let suggestedValue = dto.suggestedValue ?? null;
    if (suggestedValue !== null && (category === 'mintage' || category === 'year')) {
      suggestedValue = String(Number(suggestedValue)); // no leading zeros
    }

    try {
      const row = await this.prisma.dataReport.create({
        data: {
          userId,
          coinId,
          category,
          suggestedValue,
          shownValue: dataReportShownValue(category, coin),
          sourceUrl: dto.sourceUrl ?? null,
          note: dto.note ?? null,
        },
        select: MY_REPORT_SELECT,
      });
      return toMyDataReport(row);
    } catch (err) {
      // The partial unique index ("one open report per reporter, coin and category") catches a race.
      if (isKnownError(err, 'P2002')) {
        throw new ConflictException(OPEN_REPORT_EXISTS_MESSAGE);
      }
      throw err;
    }
  }

  async findMine(userId: string, coinId?: string): Promise<MyDataReport[]> {
    const rows = await this.prisma.dataReport.findMany({
      where: { userId, ...(coinId ? { coinId } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: MY_REPORT_SELECT,
    });
    return rows.map(toMyDataReport);
  }

  async findForAdmin(query: FindAdminReportsQueryDto): Promise<AdminDataReportsResponse> {
    const { status, category } = query;
    const where: Prisma.DataReportWhereInput = {
      ...(status !== 'all' ? { status } : {}),
      ...(category !== 'all' ? { category } : {}),
    };
    // The cap is on reports, not coins: the 200 oldest matches are grouped, so the last coin's
    // group may be cut partway. `total` counts every match.
    const [rows, total, openCount] = await Promise.all([
      this.prisma.dataReport.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: DATA_REPORT_LIMITS.adminListCap,
        select: ADMIN_REPORT_SELECT,
      }),
      this.prisma.dataReport.count({ where }),
      this.prisma.dataReport.count({ where: { status: 'open' } }),
    ]);
    return {
      openCount,
      total,
      truncated: total > DATA_REPORT_LIMITS.adminListCap,
      groups: groupReportsByCoin(rows),
    };
  }

  async openCount(): Promise<AdminDataReportsOpenCount> {
    return { open: await this.prisma.dataReport.count({ where: { status: 'open' } }) };
  }

  async resolve(id: string, adminId: string, dto: ResolveDataReportDto): Promise<AdminDataReport> {
    // Present at all (even '' or null) counts: reopening clears the reply.
    if (dto.status === 'open' && dto.reply !== undefined) {
      throw new BadRequestException('reply is not allowed when reopening a report');
    }

    const report = await this.prisma.dataReport.findUnique({
      where: { id },
      select: { id: true, status: true, userId: true, coinId: true, category: true },
    });
    if (!report) {
      throw new NotFoundException('Report not found');
    }

    if (dto.status !== 'open') {
      if (report.status !== 'open') {
        throw new ConflictException(ALREADY_RESOLVED_MESSAGE);
      }
      const reply = typeof dto.reply === 'string' && dto.reply.trim() !== '' ? dto.reply.trim() : null;
      try {
        // `status: 'open'` in the where makes the update conditional: a concurrent resolve that
        // got there first surfaces as P2025.
        const row = await this.prisma.dataReport.update({
          where: { id, status: 'open' },
          data: { status: dto.status, reply, resolvedAt: new Date(), resolvedById: adminId },
          select: ADMIN_REPORT_SELECT,
        });
        return toAdminDataReport(row);
      } catch (err) {
        if (isKnownError(err, 'P2025')) {
          throw new ConflictException(ALREADY_RESOLVED_MESSAGE);
        }
        throw err;
      }
    }

    if (report.status === 'open') {
      throw new ConflictException(ALREADY_OPEN_MESSAGE);
    }
    const collision = await this.prisma.dataReport.findFirst({
      where: {
        userId: report.userId,
        coinId: report.coinId,
        category: report.category,
        status: 'open',
        id: { not: id },
      },
      select: { id: true },
    });
    if (collision) {
      throw new ConflictException(REOPEN_COLLISION_MESSAGE);
    }
    try {
      const row = await this.prisma.dataReport.update({
        where: { id, status: { not: 'open' } },
        data: { status: 'open', reply: null, resolvedAt: null, resolvedById: null },
        select: ADMIN_REPORT_SELECT,
      });
      return toAdminDataReport(row);
    } catch (err) {
      if (isKnownError(err, 'P2002')) {
        throw new ConflictException(REOPEN_COLLISION_MESSAGE);
      }
      if (isKnownError(err, 'P2025')) {
        throw new ConflictException(ALREADY_OPEN_MESSAGE);
      }
      throw err;
    }
  }
}
