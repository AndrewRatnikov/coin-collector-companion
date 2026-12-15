/**
 * Tests for: ReportsService
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API (ReportsService) and § Interface Contract → API module
 * Covers criteria: #3, #4, #5, #6 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked entirely, with only the calls the plan names. The mock's `coin` has `findUnique` and
 * nothing else, so any coin write in the service would throw (R1). Selects are matched with
 * expect.objectContaining. P2002 / P2025 are real Prisma.PrismaClientKnownRequestError instances (same pattern as
 * admin.service.spec.ts) so an `instanceof` check in the implementation is exercised faithfully.
 */

import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDataReportDto } from './dto/create-data-report.dto';
import { FindAdminReportsQueryDto } from './dto/find-admin-reports-query.dto';
import { ResolveDataReportDto } from './dto/resolve-data-report.dto';
import { ReportsService } from './reports.service';

function makeKnownError(code: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('prisma error', { code, clientVersion: '6.19.3' });
}

const USER_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const ADMIN_ID = '9b2f1c3e-6a47-4d8e-8f10-2c5d7e9a1b34';
const COIN_ID = '7e57c011-0000-4000-8000-000000000001';
const REPORT_ID = '7e57ca70-0000-4000-8000-000000000001';

function makeCreateDto(overrides: Partial<CreateDataReportDto> = {}): CreateDataReportDto {
  return Object.assign(new CreateDataReportDto(), { category: 'mintage' as const, ...overrides });
}

function makeResolveDto(overrides: Partial<ResolveDataReportDto> = {}): ResolveDataReportDto {
  return Object.assign(new ResolveDataReportDto(), { status: 'fixed' as const, ...overrides });
}

function makeQuery(overrides: Partial<FindAdminReportsQueryDto> = {}): FindAdminReportsQueryDto {
  return Object.assign(new FindAdminReportsQueryDto(), overrides);
}

function makeCoin(overrides: Record<string, unknown> = {}) {
  return {
    status: 'approved',
    mintage: 484000,
    isKeyDate: true,
    year: 1909,
    mintMark: 'S',
    variety: 'VDB',
    diameterMm: 19.05,
    weightG: 3.11,
    thicknessMm: 1.55,
    material: 'Bronze',
    ...overrides,
  };
}

const COIN_REF = {
  id: COIN_ID,
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: 'VDB',
  name: 'Lincoln Wheat Cent',
};

function makeMyRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REPORT_ID,
    coinId: COIN_ID,
    coin: COIN_REF,
    category: 'mintage',
    suggestedValue: '500000',
    shownValue: '484000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    resolvedAt: null,
    ...overrides,
  };
}

function makeAdminRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REPORT_ID,
    category: 'mintage',
    suggestedValue: '500000',
    shownValue: '484000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    resolvedAt: null,
    user: { email: 'reporter@example.com' },
    coin: {
      ...COIN_REF,
      mintage: 484000,
      isKeyDate: true,
      diameterMm: 19.05,
      weightG: 3.11,
      thicknessMm: 1.55,
      material: 'Bronze',
      obverseImageUrl: 'https://img.example.com/secret-obverse.jpg',
      reverseImageUrl: null,
      combinedImageUrl: null,
      submittedByUserId: null,
    },
    ...overrides,
  };
}

describe('ReportsService', () => {
  let service: ReportsService;
  let prisma: {
    coin: { findUnique: jest.Mock };
    dataReport: {
      findFirst: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      coin: { findUnique: jest.fn().mockResolvedValue(makeCoin()) },
      dataReport: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(makeMyRow()),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue({
          id: REPORT_ID,
          status: 'open',
          userId: USER_ID,
          coinId: COIN_ID,
          category: 'mintage',
        }),
        update: jest.fn().mockResolvedValue(makeAdminRow({ status: 'fixed' })),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [ReportsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get(ReportsService);
  });

  describe('create (criterion #3)', () => {
    it('reads the coin by id, selecting its status and the R3 value fields', async () => {
      await service.create(USER_ID, COIN_ID, makeCreateDto());

      expect(prisma.coin.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: COIN_ID },
          select: expect.objectContaining({ status: true, mintage: true, isKeyDate: true, material: true }),
        }),
      );
    });

    it('answers 404 for a missing coin and writes nothing', async () => {
      prisma.coin.findUnique.mockResolvedValue(null);

      await expect(service.create(USER_ID, COIN_ID, makeCreateDto())).rejects.toThrow(NotFoundException);

      expect(prisma.dataReport.findFirst).not.toHaveBeenCalled();
      expect(prisma.dataReport.create).not.toHaveBeenCalled();
    });

    it.each(['pending', 'rejected'])('answers 404 for a %s coin and writes nothing', async (status) => {
      prisma.coin.findUnique.mockResolvedValue(makeCoin({ status }));

      await expect(service.create(USER_ID, COIN_ID, makeCreateDto())).rejects.toThrow(NotFoundException);

      expect(prisma.dataReport.create).not.toHaveBeenCalled();
    });

    it('looks for an open report by this user on this coin and category, and answers 409 when one exists', async () => {
      prisma.dataReport.findFirst.mockResolvedValue({ id: 'existing' });

      await expect(service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'year' }))).rejects.toThrow(
        ConflictException,
      );

      expect(prisma.dataReport.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID, coinId: COIN_ID, category: 'year', status: 'open' } }),
      );
      expect(prisma.dataReport.create).not.toHaveBeenCalled();
    });

    it('stores the report with the coin value shown at that moment (mintage as plain digits)', async () => {
      await service.create(
        USER_ID,
        COIN_ID,
        makeCreateDto({ category: 'mintage', suggestedValue: '500000', sourceUrl: 'https://example.com/x', note: 'Check it' }),
      );

      expect(prisma.dataReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            userId: USER_ID,
            coinId: COIN_ID,
            category: 'mintage',
            suggestedValue: '500000',
            shownValue: '484000',
            sourceUrl: 'https://example.com/x',
            note: 'Check it',
          },
        }),
      );
    });

    it('takes shownValue from the coin: another coin and category give another value', async () => {
      prisma.coin.findUnique.mockResolvedValue(makeCoin({ isKeyDate: false, year: 1955 }));

      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'key_date', suggestedValue: 'yes' }));
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'year', suggestedValue: '1956' }));

      const shown = prisma.dataReport.create.mock.calls.map(
        ([arg]) => (arg as { data: { shownValue: string | null } }).data.shownValue,
      );
      expect(shown).toEqual(['no', '1955']);
    });

    it('stores shownValue null for a category with no R3 value, and for a mintage that is not recorded', async () => {
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'photo' }));
      prisma.coin.findUnique.mockResolvedValue(makeCoin({ mintage: null }));
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'mintage' }));

      const data = prisma.dataReport.create.mock.calls.map(
        ([arg]) => (arg as { data: { shownValue: string | null } }).data.shownValue,
      );
      expect(data).toEqual([null, null]);
    });

    it('stores the raw JSON text for specs and mint mark', async () => {
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'specs' }));
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'mint_mark' }));

      const shown = prisma.dataReport.create.mock.calls.map(
        ([arg]) => (arg as { data: { shownValue: string | null } }).data.shownValue,
      );
      expect(shown).toEqual([
        '{"diameterMm":19.05,"weightG":3.11,"thicknessMm":1.55,"material":"Bronze"}',
        '{"mintMark":"S","variety":"VDB"}',
      ]);
    });

    it('normalises a mintage or year suggestion to a number without leading zeros', async () => {
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'mintage', suggestedValue: '0484000' }));
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'year', suggestedValue: '01943' }));

      const suggested = prisma.dataReport.create.mock.calls.map(
        ([arg]) => (arg as { data: { suggestedValue: string | null } }).data.suggestedValue,
      );
      expect(suggested).toEqual(['484000', '1943']);
    });

    it('stores absent values as null', async () => {
      await service.create(USER_ID, COIN_ID, makeCreateDto({ category: 'photo' }));

      expect(prisma.dataReport.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ suggestedValue: null, sourceUrl: null, note: null }),
        }),
      );
    });

    it('turns a unique-index violation (a race) into the same 409', async () => {
      prisma.dataReport.create.mockRejectedValue(makeKnownError('P2002'));

      await expect(service.create(USER_ID, COIN_ID, makeCreateDto())).rejects.toThrow(ConflictException);
    });

    it('lets any other database error through', async () => {
      prisma.dataReport.create.mockRejectedValue(new Error('db unavailable'));

      await expect(service.create(USER_ID, COIN_ID, makeCreateDto())).rejects.toThrow('db unavailable');
    });

    it('returns the reporter view of the stored row', async () => {
      const row = makeMyRow({ suggestedValue: '500000', note: 'Check it' });
      prisma.dataReport.create.mockResolvedValue(row);

      const result = await service.create(USER_ID, COIN_ID, makeCreateDto());

      expect(result).toMatchObject({
        id: REPORT_ID,
        coinId: COIN_ID,
        coin: COIN_REF,
        category: 'mintage',
        suggestedValue: '500000',
        shownValue: '484000',
        note: 'Check it',
        status: 'open',
        reply: null,
        resolvedAt: null,
      });
      expect(result).not.toHaveProperty('userId');
      expect(result).not.toHaveProperty('resolvedById');
    });
  });

  describe('findMine (criterion #4)', () => {
    it('filters by the caller only and orders newest first with the id as tie-break', async () => {
      await service.findMine(USER_ID);

      expect(prisma.dataReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: USER_ID },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        }),
      );
    });

    it('narrows to one coin when a coin id is given', async () => {
      await service.findMine(USER_ID, COIN_ID);

      expect(prisma.dataReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: USER_ID, coinId: COIN_ID } }),
      );
    });

    it('returns the rows as a plain array', async () => {
      const rows = [makeMyRow({ id: 'a' }), makeMyRow({ id: 'b' })];
      prisma.dataReport.findMany.mockResolvedValue(rows);

      const result = await service.findMine(USER_ID);

      expect(result.map((r) => r.id)).toEqual(['a', 'b']);
    });
  });

  describe('findForAdmin (criterion #5)', () => {
    it('defaults to open reports of every category and counts the open ones separately', async () => {
      await service.findForAdmin(makeQuery());

      expect(prisma.dataReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'open' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          take: 200,
        }),
      );
      expect(prisma.dataReport.count).toHaveBeenCalledWith({ where: { status: 'open' } });
    });

    it('leaves status and category out of the filter for all', async () => {
      await service.findForAdmin(makeQuery({ status: 'all', category: 'all' }));

      expect(prisma.dataReport.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it('filters by both when both are given, and still counts open reports across every filter', async () => {
      await service.findForAdmin(makeQuery({ status: 'fixed', category: 'mintage' }));

      expect(prisma.dataReport.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'fixed', category: 'mintage' } }),
      );
      expect(prisma.dataReport.count).toHaveBeenCalledWith({ where: { status: 'fixed', category: 'mintage' } });
      expect(prisma.dataReport.count).toHaveBeenCalledWith({ where: { status: 'open' } });
    });

    it('reports openCount, total and truncated from the counts', async () => {
      prisma.dataReport.count.mockImplementation(({ where }: { where: { status?: string; category?: string } }) =>
        Promise.resolve(where.category === 'year' ? 350 : 7),
      );

      const result = await service.findForAdmin(makeQuery({ status: 'all', category: 'year' }));

      expect(result.total).toBe(350);
      expect(result.openCount).toBe(7);
      expect(result.truncated).toBe(true);
    });

    it('is not truncated at exactly 200 and is at 201', async () => {
      prisma.dataReport.count.mockResolvedValue(200);
      const atCap = await service.findForAdmin(makeQuery());
      prisma.dataReport.count.mockResolvedValue(201);
      const overCap = await service.findForAdmin(makeQuery());

      expect(atCap.truncated).toBe(false);
      expect(overCap.truncated).toBe(true);
    });

    it('groups the rows by coin with the admin mappers and no submitter or image URL', async () => {
      prisma.dataReport.findMany.mockResolvedValue([
        makeAdminRow({ id: 'r1' }),
        makeAdminRow({ id: 'r2', user: { email: 'other@example.com' } }),
      ]);

      const result = await service.findForAdmin(makeQuery());

      expect(result.groups).toHaveLength(1);
      expect(result.groups[0].coin.id).toBe(COIN_ID);
      expect(result.groups[0].coin.photos).toEqual({ obverse: true, reverse: false, combined: false });
      expect(result.groups[0].reports.map((r) => r.reporterEmail)).toEqual(['reporter@example.com', 'other@example.com']);
      expect(JSON.stringify(result)).not.toContain('secret-obverse');
      expect(JSON.stringify(result)).not.toContain('submittedByUserId');
    });
  });

  describe('openCount (criterion #6)', () => {
    it('counts the open reports and wraps the number', async () => {
      prisma.dataReport.count.mockResolvedValue(12);

      await expect(service.openCount()).resolves.toEqual({ open: 12 });
      expect(prisma.dataReport.count).toHaveBeenCalledWith({ where: { status: 'open' } });
    });

    it('follows the count (not a constant)', async () => {
      prisma.dataReport.count.mockResolvedValue(0);

      await expect(service.openCount()).resolves.toEqual({ open: 0 });
    });
  });

  describe('resolve: a status of fixed, wont_fix or duplicate (criterion #6)', () => {
    it('answers 404 when the report does not exist', async () => {
      prisma.dataReport.findUnique.mockResolvedValue(null);

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto())).rejects.toThrow(NotFoundException);
      expect(prisma.dataReport.update).not.toHaveBeenCalled();
    });

    it('updates an open report with the status, the trimmed reply, a resolution time and the admin id', async () => {
      await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'fixed', reply: '  Fixed in fixtures  ' }));

      expect(prisma.dataReport.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REPORT_ID, status: 'open' },
          data: {
            status: 'fixed',
            reply: 'Fixed in fixtures',
            resolvedAt: expect.any(Date),
            resolvedById: ADMIN_ID,
          },
        }),
      );
    });

    it.each(['wont_fix', 'duplicate'] as const)('stores %s the same way', async (status) => {
      await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status, reply: 'Because' }));

      expect(prisma.dataReport.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status, reply: 'Because' }) }),
      );
    });

    it.each([
      ['an omitted reply', undefined],
      ['an empty reply', ''],
      ['a blank reply', '   '],
    ])('stores %s as null', async (_label, reply) => {
      await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ reply }));

      expect(prisma.dataReport.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ reply: null }) }),
      );
    });

    it('answers 409 and does not update when the report is already resolved', async () => {
      prisma.dataReport.findUnique.mockResolvedValue({
        id: REPORT_ID,
        status: 'fixed',
        userId: USER_ID,
        coinId: COIN_ID,
        category: 'mintage',
      });

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'wont_fix' }))).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.dataReport.update).not.toHaveBeenCalled();
    });

    it('answers the same 409 when the guarded update finds no open row (P2025: resolved meanwhile)', async () => {
      prisma.dataReport.update.mockRejectedValue(makeKnownError('P2025'));

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto())).rejects.toThrow(ConflictException);
    });

    it('returns the admin view of the updated row: reporter email, no user, coin or resolver', async () => {
      const resolvedAt = new Date('2026-12-02T09:00:00.000Z');
      prisma.dataReport.update.mockResolvedValue(
        makeAdminRow({ status: 'fixed', reply: 'Done', resolvedAt, user: { email: 'who@example.com' } }),
      );

      const result = await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ reply: 'Done' }));

      expect(result).toMatchObject({
        id: REPORT_ID,
        status: 'fixed',
        reply: 'Done',
        resolvedAt,
        reporterEmail: 'who@example.com',
      });
      expect(result).not.toHaveProperty('user');
      expect(result).not.toHaveProperty('coin');
      expect(result).not.toHaveProperty('resolvedById');
    });
  });

  describe('resolve: reopening with status open (criterion #6)', () => {
    const resolvedRow = {
      id: REPORT_ID,
      status: 'fixed',
      userId: USER_ID,
      coinId: COIN_ID,
      category: 'year',
    };

    it.each([
      ['an empty reply', ''],
      ['a reply', 'Reopening'],
      ['a null reply', null],
    ])('answers 400 for status open with %s, before reading anything', async (_label, reply) => {
      const dto = makeResolveDto({ status: 'open' });
      Object.assign(dto, { reply });

      await expect(service.resolve(REPORT_ID, ADMIN_ID, dto)).rejects.toThrow(BadRequestException);

      expect(prisma.dataReport.findUnique).not.toHaveBeenCalled();
      expect(prisma.dataReport.update).not.toHaveBeenCalled();
    });

    it('reopens a resolved report and clears the reply, the resolution time and the resolver', async () => {
      prisma.dataReport.findUnique.mockResolvedValue(resolvedRow);

      await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }));

      expect(prisma.dataReport.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: REPORT_ID, status: { not: 'open' } },
          data: { status: 'open', reply: null, resolvedAt: null, resolvedById: null },
        }),
      );
    });

    it('checks for another open report by the same reporter on the same coin and category first', async () => {
      prisma.dataReport.findUnique.mockResolvedValue(resolvedRow);

      await service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }));

      expect(prisma.dataReport.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: USER_ID, coinId: COIN_ID, category: 'year', status: 'open', id: { not: REPORT_ID } },
        }),
      );
    });

    it('answers 409 and does not update when such a report exists', async () => {
      prisma.dataReport.findUnique.mockResolvedValue(resolvedRow);
      prisma.dataReport.findFirst.mockResolvedValue({ id: 'other-open' });

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }))).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.dataReport.update).not.toHaveBeenCalled();
    });

    it('answers 409 when the report is already open', async () => {
      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }))).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.dataReport.update).not.toHaveBeenCalled();
    });

    it.each(['P2002', 'P2025'])('answers 409 when the update fails with %s', async (code) => {
      prisma.dataReport.findUnique.mockResolvedValue(resolvedRow);
      prisma.dataReport.update.mockRejectedValue(makeKnownError(code));

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }))).rejects.toThrow(
        ConflictException,
      );
    });

    it('lets any other database error through', async () => {
      prisma.dataReport.findUnique.mockResolvedValue(resolvedRow);
      prisma.dataReport.update.mockRejectedValue(new Error('db unavailable'));

      await expect(service.resolve(REPORT_ID, ADMIN_ID, makeResolveDto({ status: 'open' }))).rejects.toThrow(
        'db unavailable',
      );
    });
  });
});
