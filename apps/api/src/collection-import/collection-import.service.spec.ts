/**
 * Tests for: CollectionImportService
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (Service: collection-import.service.ts)
 *                   and runs/run_20261104_064643/plan.md § Approach 5 and § Interface Contract (CollectionImportService)
 *                   and runs/run_20261211_063437/plan.md § Interface Contract (CollectionImportService)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract (API: import cells)
 * Covers criteria: #2, #3, #4, #5, #6, #9, #11, #13, #22 (from runs/run_20261005_212015/prd.md);
 *                  #5, #6, #7, #8, #9, #10, #11, #12 (from runs/run_20261104_064643/prd.md);
 *                  #5, #7 (from runs/run_20261211_063437/prd.md); #21, #22 (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked entirely. Every write method the plan lists is provided as a jest.fn() so the
 * tests can prove that preview() calls none of them and confirm() without grades calls only
 * ownership.createMany. For graded confirm, $transaction runs its callback with the same mock as `tx`.
 * No real DB or network. Confirm with submissions is covered in collection-import.confirm-submissions.spec.ts;
 * confirm with details in collection-import.confirm-details.spec.ts.
 *
 * run_20261203_215929: the catalog rows spread NO_COIN_PHOTOS instead of the old image fields.
 * run_20261212_220243: a "Notes" header is now mapped to the note field, so the suggested mapping in the first
 * preview-result test gains note: 5. A new block covers preview rows' `details` and the detail warnings.
 */

import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { IMPORT_MAX_FILE_BYTES, IMPORT_MAX_ROWS, NO_COIN_PHOTOS } from '@coin-collector/shared';
import { CollectionImportService, type UploadedCsvFile } from './collection-import.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { PrismaService } from '../prisma/prisma.service';

const COIN_1909_S_VDB = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const COIN_1909_S = '9b2e5c1a-7d4f-4b8e-9a3c-1f2e3d4c5b6a';
const COIN_1950_D = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const COIN_UNLISTED = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

// What a confirm without submissions adds to the response.
const NONE_SUBMITTED = { submitted: 0, ownedExisting: 0, skipped: [] };

const approvedOrOwnPending = (userId: string) => [
  { status: 'approved' },
  { status: 'pending', submittedByUserId: userId },
];

function catalogRow(
  id: string,
  year: number,
  mintMark: string,
  variety: string,
  country = 'USA',
  denomination = 'Cent',
) {
  return {
    id,
    country,
    denomination,
    year,
    mintMark,
    variety,
    name: `${country} ${denomination} ${year}${mintMark}${variety}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

const CATALOG_ROWS = [
  catalogRow(COIN_1909_S_VDB, 1909, 'S', 'VDB'),
  catalogRow(COIN_1909_S, 1909, 'S', ''),
  catalogRow(COIN_1950_D, 1950, 'D', ''),
];

function csvFile(text: string, overrides: Partial<UploadedCsvFile> = {}): UploadedCsvFile {
  const buffer = Buffer.from(text, 'utf8');
  return { buffer, size: buffer.length, originalname: 'coins.csv', mimetype: 'text/csv', ...overrides };
}

function makePrismaMock() {
  return {
    coin: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    ownership: {
      findMany: jest.fn(),
      createMany: jest.fn(),
      create: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    userSet: {
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    userSetCoin: {
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
  };
}

type PrismaMock = ReturnType<typeof makePrismaMock>;

function expectNoWritesExcept(prisma: PrismaMock, allowed: jest.Mock[] = []) {
  const writes: Array<[string, jest.Mock]> = [
    ['coin.create', prisma.coin.create],
    ['coin.createMany', prisma.coin.createMany],
    ['coin.update', prisma.coin.update],
    ['coin.updateMany', prisma.coin.updateMany],
    ['coin.upsert', prisma.coin.upsert],
    ['coin.delete', prisma.coin.delete],
    ['coin.deleteMany', prisma.coin.deleteMany],
    ['ownership.createMany', prisma.ownership.createMany],
    ['ownership.create', prisma.ownership.create],
    ['ownership.upsert', prisma.ownership.upsert],
    ['ownership.update', prisma.ownership.update],
    ['ownership.updateMany', prisma.ownership.updateMany],
    ['ownership.delete', prisma.ownership.delete],
    ['ownership.deleteMany', prisma.ownership.deleteMany],
    ['userSet.create', prisma.userSet.create],
    ['userSet.createMany', prisma.userSet.createMany],
    ['userSet.update', prisma.userSet.update],
    ['userSet.updateMany', prisma.userSet.updateMany],
    ['userSet.upsert', prisma.userSet.upsert],
    ['userSet.delete', prisma.userSet.delete],
    ['userSet.deleteMany', prisma.userSet.deleteMany],
    ['userSetCoin.create', prisma.userSetCoin.create],
    ['userSetCoin.createMany', prisma.userSetCoin.createMany],
    ['userSetCoin.update', prisma.userSetCoin.update],
    ['userSetCoin.updateMany', prisma.userSetCoin.updateMany],
    ['userSetCoin.upsert', prisma.userSetCoin.upsert],
    ['userSetCoin.delete', prisma.userSetCoin.delete],
    ['userSetCoin.deleteMany', prisma.userSetCoin.deleteMany],
    ['$transaction', prisma.$transaction],
    ['$executeRaw', prisma.$executeRaw],
  ];
  const called = writes.filter(([, fn]) => !allowed.includes(fn) && fn.mock.calls.length > 0).map(([name]) => name);
  expect(called).toEqual([]);
}

describe('CollectionImportService', () => {
  let service: CollectionImportService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = makePrismaMock();
    prisma.coin.findMany.mockResolvedValue(CATALOG_ROWS);
    prisma.ownership.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation(async (fn: (tx: PrismaMock) => Promise<unknown>) => fn(prisma));

    const module: TestingModule = await Test.createTestingModule({
      providers: [CollectionImportService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(CollectionImportService);
  });

  describe('preview: input validation (criteria #9, #11)', () => {
    it('rejects a missing file with BadRequestException(IMPORT_FILE_REQUIRED) and reads nothing', async () => {
      const promise = service.preview('user-1', undefined, undefined);
      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_FILE_REQUIRED' });
      expect(prisma.coin.findMany).not.toHaveBeenCalled();
      expectNoWritesExcept(prisma);
    });

    it('rejects a file larger than IMPORT_MAX_FILE_BYTES with PayloadTooLargeException(IMPORT_FILE_TOO_LARGE)', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n', { size: IMPORT_MAX_FILE_BYTES + 1 });
      const promise = service.preview('user-1', file, undefined);
      await expect(promise).rejects.toBeInstanceOf(PayloadTooLargeException);
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_FILE_TOO_LARGE' });
      expect(prisma.coin.findMany).not.toHaveBeenCalled();
    });

    it('accepts a file of exactly IMPORT_MAX_FILE_BYTES (boundary)', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n', { size: IMPORT_MAX_FILE_BYTES });
      const result = await service.preview('user-1', file, undefined);
      expect(result.rows).toHaveLength(1);
    });

    it('the file limit is 5 MB (5,242,880 bytes)', async () => {
      expect(IMPORT_MAX_FILE_BYTES).toBe(5_242_880);
      const justOver = csvFile('Year,Country,Denomination\n1950,USA,Cent\n', { size: 1_048_577 });
      await expect(service.preview('user-1', justOver, undefined)).resolves.toBeDefined();
    });

    it.each([
      ['an empty file', Buffer.alloc(0), 'IMPORT_EMPTY'],
      ['a binary file (NUL bytes)', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x01]), 'IMPORT_NOT_CSV'],
      ['a non-UTF-8 file', Buffer.from([0x59, 0x65, 0x61, 0x72, 0x2c, 0xe9, 0x0a, 0x31]), 'IMPORT_NOT_UTF8'],
      ['a header-only file', Buffer.from('Year,Country,Denomination\n', 'utf8'), 'IMPORT_NO_DATA_ROWS'],
      ['blank lines only', Buffer.from('\n\n\n', 'utf8'), 'IMPORT_EMPTY'],
    ])('maps %s to BadRequestException(%s)', async (_label, buffer, code) => {
      const file: UploadedCsvFile = { buffer, size: buffer.length, originalname: 'x.csv', mimetype: 'text/csv' };
      const promise = service.preview('user-1', file, undefined);
      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toMatchObject({ message: code });
      expectNoWritesExcept(prisma);
    });

    it('rejects more than IMPORT_MAX_ROWS data rows with IMPORT_TOO_MANY_ROWS and accepts exactly the limit', async () => {
      const header = 'Year,Country,Denomination\n';
      const rowsOf = (n: number) => Array.from({ length: n }, () => '1950,USA,Cent').join('\n');

      const tooMany = service.preview('user-1', csvFile(header + rowsOf(IMPORT_MAX_ROWS + 1)), undefined);
      await expect(tooMany).rejects.toBeInstanceOf(BadRequestException);
      await expect(tooMany).rejects.toMatchObject({ message: 'IMPORT_TOO_MANY_ROWS' });

      const ok = await service.preview('user-1', csvFile(header + rowsOf(IMPORT_MAX_ROWS)), undefined);
      expect(ok.rows).toHaveLength(IMPORT_MAX_ROWS);
      expect(ok.summary.total).toBe(IMPORT_MAX_ROWS);
    });

    it.each(['not json', '{"year":0,"country":0}', '{"price":1}', '{"year":9}'])(
      'rejects the invalid mapping %j with IMPORT_INVALID_MAPPING',
      async (mapping) => {
        const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
        const promise = service.preview('user-1', file, mapping);
        await expect(promise).rejects.toBeInstanceOf(BadRequestException);
        await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_MAPPING' });
      },
    );

    it('rejects a grade mapped to the same column as another field', async () => {
      const file = csvFile('Year,Country,Denomination,Grade\n1950,USA,Cent,VF\n');
      const promise = service.preview('user-1', file, '{"year":0,"country":1,"denomination":2,"grade":0}');
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_MAPPING' });
    });
  });

  describe('preview: result (criteria #13, #22)', () => {
    it('parses, suggests a mapping, matches against the catalog and summarises', async () => {
      const file = csvFile(
        'Year,Country,Denomination,Mint Mark,Variety,Notes\n' +
          '1909,USA,Cent,S,VDB,keeper\n' +
          '1950,United States,1 cent,D,,\n' +
          '1960,USA,Cent,D,,\n',
      );
      const result = await service.preview('user-1', file, undefined);

      expect(result.headers).toEqual(['Year', 'Country', 'Denomination', 'Mint Mark', 'Variety', 'Notes']);
      expect(result.delimiter).toBe(',');
      expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3, variety: 4, note: 5 });
      expect(result.rows).toHaveLength(3);
      expect(result.rows.map((r) => r.line)).toEqual([2, 3, 4]);
      expect(result.rows.map((r) => r.status)).toEqual(['matched', 'matched', 'unmatched']);
      expect(result.rows[0].coin?.id).toBe(COIN_1909_S_VDB);
      expect(result.rows[1].coin?.id).toBe(COIN_1950_D);
      expect(result.rows[2].reason).toBe('no_such_coin');
      expect(result.summary).toMatchObject({ total: 3, matched: 2, unmatched: 1, ambiguous: 0, invalid: 0, toImport: 2 });
    });

    it('uses the semicolon delimiter and a supplied mapping instead of the suggested one', async () => {
      // Header names would suggest nothing useful; the explicit mapping tells the server which column is which.
      const file = csvFile('a;b;c\nUSA;Cent;1950\nUSA;Cent;1909\n');
      const mapping = JSON.stringify({ country: 0, denomination: 1, year: 2 });
      const result = await service.preview('user-1', file, mapping);

      expect(result.delimiter).toBe(';');
      expect(result.mapping).toEqual({ country: 0, denomination: 1, year: 2 });
      expect(result.rows[0].status).toBe('matched');
      expect(result.rows[0].coin?.id).toBe(COIN_1950_D);
      expect(result.rows[0].values).toEqual(['USA', 'Cent', '1950']);
    });

    it('falls back to the suggested mapping when the mapping field is empty', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      const result = await service.preview('user-1', file, '');
      expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2 });
    });

    it('a different explicit mapping produces a different result for the same file', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      const suggested = await service.preview('user-1', file, undefined);
      const swapped = await service.preview('user-1', file, JSON.stringify({ year: 2, country: 1, denomination: 0 }));
      expect(suggested.rows[0].status).toBe('matched');
      expect(swapped.rows[0].status).toBe('invalid');
      expect(swapped.rows[0].reason).toBe('year_invalid');
    });

    it('flags coins the user already owns using ownership.findMany', async () => {
      prisma.ownership.findMany.mockResolvedValue([{ coinId: COIN_1950_D }]);
      const file = csvFile('Year,Country,Denomination,Mint\n1950,USA,Cent,D\n1909,USA,Cent,S\n');
      const result = await service.preview('user-1', file, undefined);

      expect(result.rows[0].coin?.id).toBe(COIN_1950_D);
      expect(result.rows[0].alreadyOwned).toBe(true);
      expect(result.rows[0].coin?.owned).toBe(true);
      expect(result.summary.alreadyOwned).toBe(1);
      expect(result.summary.toImport).toBe(result.summary.matched - 1);
    });

    it('does not leak catalog-only fields into the response coins', async () => {
      const file = csvFile('Year,Country,Denomination,Mint\n1950,USA,Cent,D\n');
      const result = await service.preview('user-1', file, undefined);
      expect(Object.keys(result.rows[0].coin ?? {}).sort()).toEqual(
        ['country', 'denomination', 'id', 'mintMark', 'name', 'owned', 'status', 'variety', 'year'].sort(),
      );
    });

    it("returns the coin status of a match on the user's own pending coin, and parsed facts only for unmatched rows", async () => {
      prisma.coin.findMany.mockResolvedValue([
        ...CATALOG_ROWS,
        { ...catalogRow(COIN_UNLISTED, 1967, '', '', 'Canada', '1 Cent'), status: 'pending' },
      ]);
      const file = csvFile('Year,Country,Denomination\n1967,Canada,1 Cent\n1968,Canada,1 Cent\n');

      const result = await service.preview('user-1', file, undefined);

      expect(result.rows[0].coin).toMatchObject({ id: COIN_UNLISTED, status: 'pending' });
      expect(result.rows[0].parsed).toBeNull();
      // The pending coin counts for matching only: Canada is not an approved catalog country.
      expect(result.rows[1].parsed).toEqual({
        country: null,
        countryRaw: 'Canada',
        denomination: null,
        denominationRaw: '1 Cent',
        year: 1968,
        mintMark: '',
        variety: '',
      });
    });
  });

  describe('preview: details (run_20261212_220243, criteria #21, #22)', () => {
    const header = 'Year,Country,Denomination,Mint Mark,Quantity,Price paid,Currency,Notes\n';

    it('returns the values read from each row, and maps all four columns without manual help', async () => {
      const file = csvFile(
        header + '1950,USA,Cent,D,3,"1,450.50",eur,"two\nlines"\n' + '1909,USA,Cent,S,,,,\n',
      );
      const result = await service.preview('user-1', file, undefined);

      expect(result.mapping).toMatchObject({ copies: 4, totalPaid: 5, currency: 6, note: 7 });
      expect(result.rows[0].details).toEqual({
        quantity: 3,
        pricePaid: '1450.50',
        currency: 'EUR',
        note: 'two\nlines',
      });
      expect(result.rows[1].details).toEqual({ quantity: null, pricePaid: null, currency: null, note: null });
      expect(result.warnings).toEqual([]);
    });

    it('reads a different row differently', async () => {
      const file = csvFile(header + '1950,USA,Cent,D,7,€9,,hi\n' + '1909,USA,Cent,S,2,$4,,\n');
      const result = await service.preview('user-1', file, undefined);

      expect(result.rows[0].details).toMatchObject({ quantity: 7, pricePaid: '9.00', currency: 'EUR', note: 'hi' });
      expect(result.rows[1].details).toMatchObject({ quantity: 2, pricePaid: '4.00', currency: 'USD', note: null });
    });

    it('has no details key when none of the four columns is mapped', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      const result = await service.preview('user-1', file, undefined);

      expect(result.rows[0]).not.toHaveProperty('details');
    });

    it('has the details key as soon as one of the four columns is mapped', async () => {
      const mapping = JSON.stringify({ year: 0, country: 1, denomination: 2, note: 3 });
      const result = await service.preview('user-1', csvFile('a,b,c,d\n1950,USA,Cent,hello\n'), mapping);

      expect(result.rows[0].details).toEqual({ quantity: null, pricePaid: null, currency: null, note: 'hello' });
    });

    it('lists unreadable cells as warnings after the grade ones, and keeps the row status', async () => {
      const file = csvFile(
        'Year,Country,Denomination,Mint Mark,Grade,Quantity,Price paid,Notes\n' +
          '1950,USA,Cent,D,shiny,two,zł 5,ok\n' +
          '1909,USA,Cent,S,VF,1,5,' +
          'x'.repeat(1001) +
          '\n',
      );
      const result = await service.preview('user-1', file, undefined);

      expect(result.rows.map((r) => r.status)).toEqual(['matched', 'matched']);
      expect(result.warnings).toEqual([
        { line: 2, code: 'grade_not_recognised', value: 'shiny' },
        { line: 2, code: 'copies_not_recognised', value: 'two' },
        { line: 2, code: 'price_not_recognised', value: 'zł 5' },
        { line: 3, code: 'note_too_long', value: '' },
      ]);
      expect(result.rows[0].details).toMatchObject({ quantity: null, pricePaid: null });
      expect(result.rows[1].details?.note).toBeNull();
    });

    it('never returns stored values: the preview reads no ownership columns beyond coinId', async () => {
      prisma.ownership.findMany.mockResolvedValue([{ coinId: COIN_1950_D }]);
      await service.preview('user-1', csvFile(header + '1950,USA,Cent,D,2,5,USD,n\n'), undefined);

      expect(prisma.ownership.findMany).toHaveBeenCalledWith({ where: { userId: 'user-1' }, select: { coinId: true } });
    });
  });

  describe('preview: grades (criteria #2, #4, #5, #6, #7, #10)', () => {
    const header = 'Year,Country,Denomination,Mint Mark,Grade\n';

    it('suggests the Grade column and returns the normalised grade on every row', async () => {
      const file = csvFile(
        header + '1950,USA,Cent,D,mbc\n' + '1909,USA,Cent,S,EF\n' + '1960,USA,Cent,D,SC\n',
      );
      const result = await service.preview('user-1', file, undefined);

      expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3, grade: 4 });
      expect(result.rows.map((r) => r.grade)).toEqual(['VF', 'XF', 'UNC']);
      expect(result.rows.map((r) => r.status)).toEqual(['matched', 'matched', 'unmatched']);
      expect(result.warnings).toEqual([]);
    });

    it('normalises Spanish values, aliases, case and whitespace', async () => {
      const file = csvFile(
        header +
          '1950,USA,Cent,D,RC\n' +
          '1950,USA,Cent,D,BC-\n' +
          '1950,USA,Cent,D,BC\n' +
          '1950,USA,Cent,D,EBC+\n' +
          '1950,USA,Cent,D,  bu  \n' +
          '1950,USA,Cent,D,aUNC\n',
      );
      const result = await service.preview('user-1', file, undefined);
      expect(result.rows.map((r) => r.grade)).toEqual(['G', 'VG', 'F', 'AU', 'UNC', 'AU']);
    });

    it('gives grade null for empty cells without a warning', async () => {
      const file = csvFile(header + '1950,USA,Cent,D,\n' + '1909,USA,Cent,S,   \n');
      const result = await service.preview('user-1', file, undefined);
      expect(result.rows.map((r) => r.grade)).toEqual([null, null]);
      expect(result.warnings).toEqual([]);
    });

    it('warns about unrecognised values with the row line and the trimmed original value, keeping the status', async () => {
      const file = csvFile(
        header + '1950,USA,Cent,D,VF\n' + '1909,USA,Cent,S,shiny\n' + '1960,USA,Cent,D, MS-65 \n',
      );
      const result = await service.preview('user-1', file, undefined);

      expect(result.rows.map((r) => r.grade)).toEqual(['VF', null, null]);
      expect(result.rows.map((r) => r.status)).toEqual(['matched', 'matched', 'unmatched']);
      expect(result.warnings).toEqual([
        { line: 3, code: 'grade_not_recognised', value: 'shiny' },
        { line: 4, code: 'grade_not_recognised', value: 'MS-65' },
      ]);
      expect(result.summary.toImport).toBe(2);
    });

    it('uses an explicit mapping for the grade column', async () => {
      const file = csvFile('a,b,c,d\n1950,USA,Cent,xf\n');
      const result = await service.preview('user-1', file, JSON.stringify({ year: 0, country: 1, denomination: 2, grade: 3 }));
      expect(result.mapping.grade).toBe(3);
      expect(result.rows[0].grade).toBe('XF');
    });

    it('treats a Grade column set to unmapped as no grades and no warnings', async () => {
      const file = csvFile(header + '1950,USA,Cent,D,VF\n' + '1909,USA,Cent,S,shiny\n');
      const mapping = JSON.stringify({ year: 0, country: 1, denomination: 2, mintMark: 3, grade: null });
      const result = await service.preview('user-1', file, mapping);

      expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3 });
      expect(result.rows.map((r) => r.grade)).toEqual([null, null]);
      expect(result.warnings).toEqual([]);
    });

    it('returns grade null and warnings [] for a file without a Grade column', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      const result = await service.preview('user-1', file, undefined);
      expect(result.rows[0].grade).toBeNull();
      expect(result.warnings).toEqual([]);
    });

    it('shows the grade of an already-owned row too, and still writes nothing', async () => {
      prisma.ownership.findMany.mockResolvedValue([{ coinId: COIN_1950_D }]);
      const file = csvFile(header + '1950,USA,Cent,D,AU\n');
      const result = await service.preview('user-1', file, undefined);
      expect(result.rows[0]).toMatchObject({ alreadyOwned: true, grade: 'AU' });
      expectNoWritesExcept(prisma);
    });
  });

  describe('preview: reads only (criteria #2, #4, #22)', () => {
    it('loads approved coins and the own pending coins, with the catalog select, and the user\'s ownership', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      await service.preview('user-42', file, undefined);

      expect(prisma.coin.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.coin.findMany).toHaveBeenCalledWith({
        where: { OR: approvedOrOwnPending('user-42') },
        select: CATALOG_COIN_SELECT,
      });
      expect(prisma.ownership.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.ownership.findMany).toHaveBeenCalledWith({ where: { userId: 'user-42' }, select: { coinId: true } });
    });

    it('scopes ownership to the userId it was called with', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n');
      await service.preview('user-a', file, undefined);
      await service.preview('user-b', file, undefined);
      expect(prisma.ownership.findMany).toHaveBeenNthCalledWith(1, { where: { userId: 'user-a' }, select: { coinId: true } });
      expect(prisma.ownership.findMany).toHaveBeenNthCalledWith(2, { where: { userId: 'user-b' }, select: { coinId: true } });
    });

    it('calls no create/update/delete/upsert/$transaction/$executeRaw on success', async () => {
      const file = csvFile('Year,Country,Denomination\n1950,USA,Cent\n1909,USA,Cent\n');
      await service.preview('user-1', file, undefined);
      expectNoWritesExcept(prisma);
    });

    it('calls no write method when the file is rejected either', async () => {
      await service.preview('user-1', csvFile('Year,Country,Denomination\n'), undefined).catch(() => undefined);
      await service.preview('user-1', undefined, undefined).catch(() => undefined);
      expectNoWritesExcept(prisma);
    });
  });

  describe('confirm (criteria #3, #4, #5, #6)', () => {
    it('validates ids against approved or own pending coins, then writes only ownership.createMany with skipDuplicates', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S_VDB }, { id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 2 });

      const result = await service.confirm('user-1', [COIN_1909_S_VDB, COIN_1950_D]);

      expect(prisma.coin.findMany).toHaveBeenCalledWith({
        where: { id: { in: [COIN_1909_S_VDB, COIN_1950_D] }, OR: approvedOrOwnPending('user-1') },
        select: { id: true },
      });
      expect(prisma.ownership.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.ownership.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 'user-1', coinId: COIN_1909_S_VDB },
          { userId: 'user-1', coinId: COIN_1950_D },
        ],
        skipDuplicates: true,
      });
      expect(result).toEqual({ requested: 2, created: 2, alreadyOwned: 0, ...NONE_SUBMITTED });
      expectNoWritesExcept(prisma, [prisma.ownership.createMany]);
    });

    it('de-duplicates ids in first-seen order and reports requested as the unique count', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }, { id: COIN_1909_S }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 2 });

      const result = await service.confirm('user-9', [COIN_1950_D, COIN_1909_S, COIN_1950_D, COIN_1950_D]);

      expect(prisma.coin.findMany).toHaveBeenCalledWith({
        where: { id: { in: [COIN_1950_D, COIN_1909_S] }, OR: approvedOrOwnPending('user-9') },
        select: { id: true },
      });
      expect(prisma.ownership.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 'user-9', coinId: COIN_1950_D },
          { userId: 'user-9', coinId: COIN_1909_S },
        ],
        skipDuplicates: true,
      });
      expect(result).toEqual({ requested: 2, created: 2, alreadyOwned: 0, ...NONE_SUBMITTED });
    });

    it('reports alreadyOwned as requested minus created', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S_VDB }, { id: COIN_1909_S }, { id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      const some = await service.confirm('user-1', [COIN_1909_S_VDB, COIN_1909_S, COIN_1950_D]);
      expect(some).toEqual({ requested: 3, created: 1, alreadyOwned: 2, ...NONE_SUBMITTED });

      prisma.ownership.createMany.mockResolvedValue({ count: 0 });
      const none = await service.confirm('user-1', [COIN_1909_S_VDB, COIN_1909_S, COIN_1950_D]);
      expect(none).toEqual({ requested: 3, created: 0, alreadyOwned: 3, ...NONE_SUBMITTED });
    });

    it('rejects with BadRequestException(IMPORT_UNKNOWN_COIN) and writes nothing when an id is not an allowed coin', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S_VDB }]);

      const promise = service.confirm('user-1', [COIN_1909_S_VDB, COIN_1950_D]);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_UNKNOWN_COIN' });
      expect(prisma.ownership.createMany).not.toHaveBeenCalled();
      expectNoWritesExcept(prisma);
    });

    it('compares against the unique count, so duplicates of one valid id do not trigger IMPORT_UNKNOWN_COIN', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      const result = await service.confirm('user-1', [COIN_1950_D, COIN_1950_D]);
      expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
    });
  });

  describe('confirm: without grades keeps the old path (criterion #10)', () => {
    it.each([['omitted', undefined], ['an empty array', [] as never[]]])(
      'with grades %s calls createMany once, no $transaction and no updateMany',
      async (_label, grades) => {
        prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
        prisma.ownership.createMany.mockResolvedValue({ count: 1 });

        const result = await service.confirm('user-1', [COIN_1950_D], grades);

        expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
        expect(prisma.ownership.createMany).toHaveBeenCalledWith({
          data: [{ userId: 'user-1', coinId: COIN_1950_D }],
          skipDuplicates: true,
        });
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(prisma.ownership.updateMany).not.toHaveBeenCalled();
        expectNoWritesExcept(prisma, [prisma.ownership.createMany]);
      },
    );

    it.each([['omitted', undefined], ['an empty array', [] as never[]]])(
      'with submissions %s makes no count, lookup, ownership read or lock',
      async (_label, submissions) => {
        prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
        prisma.ownership.createMany.mockResolvedValue({ count: 1 });

        const result = await service.confirm('user-1', [COIN_1950_D], [], submissions);

        expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
        expect(prisma.coin.findMany).toHaveBeenCalledTimes(1);
        expect(prisma.coin.count).not.toHaveBeenCalled();
        expect(prisma.ownership.findMany).not.toHaveBeenCalled();
        expect(prisma.$executeRaw).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoWritesExcept(prisma, [prisma.ownership.createMany]);
      },
    );

    it.each([['omitted', undefined], ['an empty array', [] as never[]]])(
      'with details %s the database calls are exactly the old ones (no raw statement, no transaction)',
      async (_label, details) => {
        prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
        prisma.ownership.createMany.mockResolvedValue({ count: 1 });

        const result = await service.confirm('user-1', [COIN_1950_D], [], [], details);

        expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
        expect(prisma.$executeRaw).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoWritesExcept(prisma, [prisma.ownership.createMany]);
      },
    );
  });

  describe('confirm: with grades (criteria #8, #9, #11)', () => {
    it('creates the ownership then sets the grade of a new coin in one transaction', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.confirm('user-1', [COIN_1950_D], [{ coinId: COIN_1950_D, grade: 'VF' }]);

      expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.ownership.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.ownership.createMany).toHaveBeenCalledWith({
        data: [{ userId: 'user-1', coinId: COIN_1950_D }],
        skipDuplicates: true,
      });
      expect(prisma.ownership.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.ownership.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', coinId: { in: [COIN_1950_D] } },
        data: { grade: 'VF' },
      });
      // createMany runs before updateMany
      expect(prisma.ownership.createMany.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.ownership.updateMany.mock.invocationCallOrder[0],
      );
      expectNoWritesExcept(prisma, [prisma.$transaction, prisma.ownership.createMany, prisma.ownership.updateMany]);
    });

    it('does not put a grade key into the createMany data', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      await service.confirm('user-1', [COIN_1950_D], [{ coinId: COIN_1950_D, grade: 'AU' }]);
      const arg = prisma.ownership.createMany.mock.calls[0][0] as { data: Array<Record<string, unknown>> };
      expect(arg.data.every((d) => !('grade' in d))).toBe(true);
    });

    it('overwrites the grade of an already-owned coin (createMany count 0) and reports it as already owned', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 0 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.confirm('user-1', [COIN_1950_D], [{ coinId: COIN_1950_D, grade: 'UNC' }]);

      expect(result).toEqual({ requested: 1, created: 0, alreadyOwned: 1, ...NONE_SUBMITTED });
      expect(prisma.ownership.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', coinId: { in: [COIN_1950_D] } },
        data: { grade: 'UNC' },
      });
    });

    it('uses the createMany count for the result, not the number of graded coins', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S_VDB }, { id: COIN_1909_S }, { id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 2 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.confirm(
        'user-1',
        [COIN_1909_S_VDB, COIN_1909_S, COIN_1950_D],
        [{ coinId: COIN_1950_D, grade: 'F' }],
      );

      expect(result).toEqual({ requested: 3, created: 2, alreadyOwned: 1, ...NONE_SUBMITTED });
    });

    it('never writes a grade for coins that were sent without one (blank, unknown or unmapped never wipe)', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S_VDB }, { id: COIN_1909_S }, { id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 0 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      await service.confirm(
        'user-1',
        [COIN_1909_S_VDB, COIN_1909_S, COIN_1950_D],
        [{ coinId: COIN_1909_S, grade: 'XF' }],
      );

      expect(prisma.ownership.updateMany).toHaveBeenCalledTimes(1);
      const arg = prisma.ownership.updateMany.mock.calls[0][0] as { where: { coinId: { in: string[] } } };
      expect(arg.where.coinId.in).toEqual([COIN_1909_S]);
      expect(arg.where.coinId.in).not.toContain(COIN_1909_S_VDB);
      expect(arg.where.coinId.in).not.toContain(COIN_1950_D);
    });

    it('never writes a null grade', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S }, { id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 0 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      await service.confirm('user-1', [COIN_1909_S, COIN_1950_D], [{ coinId: COIN_1909_S, grade: 'G' }]);

      for (const [arg] of prisma.ownership.updateMany.mock.calls as Array<[{ data: { grade: unknown } }]>) {
        expect(arg.data.grade).not.toBeNull();
        expect(arg.data.grade).toBe('G');
      }
    });

    it('groups ids by grade into one updateMany per grade, in COIN_GRADES order and grades order within a group', async () => {
      prisma.coin.findMany.mockResolvedValue([
        { id: COIN_1909_S_VDB },
        { id: COIN_1909_S },
        { id: COIN_1950_D },
      ]);
      prisma.ownership.createMany.mockResolvedValue({ count: 3 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      await service.confirm(
        'user-1',
        [COIN_1909_S_VDB, COIN_1909_S, COIN_1950_D],
        [
          { coinId: COIN_1950_D, grade: 'UNC' },
          { coinId: COIN_1909_S_VDB, grade: 'VG' },
          { coinId: COIN_1909_S, grade: 'UNC' },
        ],
      );

      expect(prisma.ownership.updateMany).toHaveBeenCalledTimes(2);
      expect(prisma.ownership.updateMany).toHaveBeenNthCalledWith(1, {
        where: { userId: 'user-1', coinId: { in: [COIN_1909_S_VDB] } },
        data: { grade: 'VG' },
      });
      expect(prisma.ownership.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 'user-1', coinId: { in: [COIN_1950_D, COIN_1909_S] } },
        data: { grade: 'UNC' },
      });
    });

    it('issues at most one updateMany per distinct grade', async () => {
      const grades = ['G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC'] as const;
      const ids = [
        COIN_1909_S_VDB,
        COIN_1909_S,
        COIN_1950_D,
        'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c01',
        'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c02',
        'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c03',
        'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c04',
      ];
      prisma.coin.findMany.mockResolvedValue(ids.map((id) => ({ id })));
      prisma.ownership.createMany.mockResolvedValue({ count: 7 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      await service.confirm(
        'user-1',
        ids,
        ids.map((coinId, i) => ({ coinId, grade: grades[6 - i] })),
      );

      expect(prisma.ownership.updateMany).toHaveBeenCalledTimes(7);
      const order = (prisma.ownership.updateMany.mock.calls as Array<[{ data: { grade: string } }]>).map(
        ([arg]) => arg.data.grade,
      );
      expect(order).toEqual(['G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC']);
    });

    it('scopes every updateMany to the calling user', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });
      await service.confirm('user-77', [COIN_1950_D], [{ coinId: COIN_1950_D, grade: 'XF' }]);
      expect(prisma.ownership.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ userId: 'user-77' }) }),
      );
    });

    it('de-duplicates coinIds but still applies the grade', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      prisma.ownership.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.confirm(
        'user-1',
        [COIN_1950_D, COIN_1950_D],
        [{ coinId: COIN_1950_D, grade: 'AU' }],
      );

      expect(result).toEqual({ requested: 1, created: 1, alreadyOwned: 0, ...NONE_SUBMITTED });
      expect(prisma.ownership.updateMany).toHaveBeenCalledTimes(1);
    });

    it('rejects a grade whose coinId is not in coinIds with IMPORT_INVALID_GRADES before any DB call', async () => {
      const promise = service.confirm('user-1', [COIN_1950_D], [{ coinId: COIN_UNLISTED, grade: 'F' }]);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_GRADES' });
      expect(prisma.coin.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expectNoWritesExcept(prisma);
    });

    it('rejects two grade entries for the same coin with IMPORT_INVALID_GRADES before any DB call', async () => {
      const promise = service.confirm(
        'user-1',
        [COIN_1950_D],
        [
          { coinId: COIN_1950_D, grade: 'F' },
          { coinId: COIN_1950_D, grade: 'F' },
        ],
      );

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_GRADES' });
      expect(prisma.coin.findMany).not.toHaveBeenCalled();
      expectNoWritesExcept(prisma);
    });

    it('rejects one stray coinId even when other grade entries are valid', async () => {
      const promise = service.confirm(
        'user-1',
        [COIN_1950_D, COIN_1909_S],
        [
          { coinId: COIN_1950_D, grade: 'VF' },
          { coinId: COIN_UNLISTED, grade: 'VF' },
        ],
      );
      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_GRADES' });
      expectNoWritesExcept(prisma);
    });

    it('still reports IMPORT_UNKNOWN_COIN and writes nothing when a graded coin is not an allowed coin', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1909_S }]);

      const promise = service.confirm(
        'user-1',
        [COIN_1909_S, COIN_1950_D],
        [{ coinId: COIN_1950_D, grade: 'VF' }],
      );

      await expect(promise).rejects.toMatchObject({ message: 'IMPORT_UNKNOWN_COIN' });
      expect(prisma.ownership.createMany).not.toHaveBeenCalled();
      expect(prisma.ownership.updateMany).not.toHaveBeenCalled();
      expectNoWritesExcept(prisma);
    });

    it('propagates a failing updateMany so the transaction rolls back', async () => {
      prisma.coin.findMany.mockResolvedValue([{ id: COIN_1950_D }]);
      prisma.ownership.createMany.mockResolvedValue({ count: 1 });
      prisma.ownership.updateMany.mockRejectedValue(new Error('db down'));

      await expect(
        service.confirm('user-1', [COIN_1950_D], [{ coinId: COIN_1950_D, grade: 'VF' }]),
      ).rejects.toThrow('db down');
    });
  });
});
