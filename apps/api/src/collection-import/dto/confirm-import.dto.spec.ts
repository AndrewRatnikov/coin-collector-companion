/**
 * Tests for: ConfirmImportDto, ImportConfirmGradeDto, ImportConfirmSubmissionDto
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (DTOs)
 *                   and runs/run_20261104_064643/plan.md § Approach 6
 *                   and runs/run_20261211_063437/plan.md § Approach 5 (DTO)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract (API: POST /collection/import/confirm)
 * Covers criteria: #6 (ids validated), #9 (confirm at most IMPORT_MAX_ROWS ids) (from run_20261005_212015 prd.md);
 *                  #11 (grades validated against COIN_GRADES) (from run_20261104_064643 prd.md);
 *                  #8, #9 (from run_20261211_063437 prd.md); #23 (from run_20261212_220243 prd.md)
 *
 * run_20261212_220243: new blocks for `details` (at most 2,000 entries) and for the four optional detail
 * fields on a submission. All earlier tests are unchanged.
 *
 * CONTRACT_GAP: none.
 *
 * Exercises the real class-validator decorators; fixtures use real UUID v4 values.
 */

import { COIN_GRADES, IMPORT_MAX_ROWS, IMPORT_MAX_SUBMISSIONS, OWNERSHIP_CURRENCIES } from '@coin-collector/shared';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConfirmImportDto, ImportConfirmGradeDto, ImportConfirmSubmissionDto } from './confirm-import.dto';
import { PreviewImportDto } from './preview-import.dto';

const UUID_A = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const UUID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

async function validateConfirm(body: unknown) {
  return validate(plainToInstance(ConfirmImportDto, body));
}

function uuidV4(i: number): string {
  const hex = i.toString(16).padStart(12, '0');
  return `3fa85f64-5717-4562-b3fc-${hex}`;
}

describe('ConfirmImportDto', () => {
  it('passes with one or several UUID v4 ids', async () => {
    expect(await validateConfirm({ coinIds: [UUID_A] })).toHaveLength(0);
    expect(await validateConfirm({ coinIds: [UUID_A, UUID_B] })).toHaveLength(0);
  });

  it('fails when coinIds is missing', async () => {
    const errors = await validateConfirm({});
    expect(errors.some((e) => e.property === 'coinIds')).toBe(true);
  });

  it('fails when coinIds is not an array', async () => {
    expect((await validateConfirm({ coinIds: UUID_A })).some((e) => e.property === 'coinIds')).toBe(true);
    expect((await validateConfirm({ coinIds: { 0: UUID_A } })).some((e) => e.property === 'coinIds')).toBe(true);
  });

  it('fails for an empty array', async () => {
    const errors = await validateConfirm({ coinIds: [] });
    expect(errors.some((e) => e.property === 'coinIds')).toBe(true);
  });

  it('fails when any element is not a UUID v4', async () => {
    expect((await validateConfirm({ coinIds: [UUID_A, 'not-a-uuid'] })).some((e) => e.property === 'coinIds')).toBe(true);
    expect((await validateConfirm({ coinIds: [123] })).some((e) => e.property === 'coinIds')).toBe(true);
    // v1 UUID is not accepted
    expect(
      (await validateConfirm({ coinIds: ['c232ab00-9414-11ec-b3c8-9f6bdeced846'] })).some((e) => e.property === 'coinIds'),
    ).toBe(true);
  });

  it(`passes with exactly ${IMPORT_MAX_ROWS} ids and fails with ${IMPORT_MAX_ROWS + 1}`, async () => {
    const atLimit = Array.from({ length: IMPORT_MAX_ROWS }, (_, i) => uuidV4(i));
    const overLimit = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => uuidV4(i));
    expect(await validateConfirm({ coinIds: atLimit })).toHaveLength(0);
    expect((await validateConfirm({ coinIds: overLimit })).some((e) => e.property === 'coinIds')).toBe(true);
  });

  describe('grades', () => {
    it('passes without grades (backward compatible) and with an empty grades array', async () => {
      expect(await validateConfirm({ coinIds: [UUID_A] })).toHaveLength(0);
      expect(await validateConfirm({ coinIds: [UUID_A], grades: [] })).toHaveLength(0);
    });

    it('passes with valid grade entries', async () => {
      expect(
        await validateConfirm({
          coinIds: [UUID_A, UUID_B],
          grades: [
            { coinId: UUID_A, grade: 'VF' },
            { coinId: UUID_B, grade: 'UNC' },
          ],
        }),
      ).toHaveLength(0);
    });

    it.each(COIN_GRADES.map((g) => [g]))('accepts the grade %s', async (grade) => {
      expect(await validateConfirm({ coinIds: [UUID_A], grades: [{ coinId: UUID_A, grade }] })).toHaveLength(0);
    });

    it('produces ImportConfirmGradeDto instances for the nested entries', () => {
      const dto = plainToInstance(ConfirmImportDto, {
        coinIds: [UUID_A],
        grades: [{ coinId: UUID_A, grade: 'F' }],
      });
      expect(dto.grades?.[0]).toBeInstanceOf(ImportConfirmGradeDto);
    });

    it.each([
      ['a Spanish abbreviation', 'MBC'],
      ['a lower-case grade', 'vf'],
      ['an unknown grade', 'MS-65'],
      ['an empty string', ''],
      ['null', null],
      ['a number', 4],
    ])('rejects %s as a grade', async (_label, grade) => {
      const errors = await validateConfirm({ coinIds: [UUID_A], grades: [{ coinId: UUID_A, grade }] });
      expect(errors.some((e) => e.property === 'grades')).toBe(true);
    });

    it('rejects a missing grade', async () => {
      const errors = await validateConfirm({ coinIds: [UUID_A], grades: [{ coinId: UUID_A }] });
      expect(errors.some((e) => e.property === 'grades')).toBe(true);
    });

    it('rejects a coinId that is not a UUID v4', async () => {
      const bad = await validateConfirm({ coinIds: [UUID_A], grades: [{ coinId: 'not-a-uuid', grade: 'F' }] });
      expect(bad.some((e) => e.property === 'grades')).toBe(true);
      const v1 = await validateConfirm({
        coinIds: [UUID_A],
        grades: [{ coinId: 'c232ab00-9414-11ec-b3c8-9f6bdeced846', grade: 'F' }],
      });
      expect(v1.some((e) => e.property === 'grades')).toBe(true);
    });

    it('rejects a missing coinId', async () => {
      const errors = await validateConfirm({ coinIds: [UUID_A], grades: [{ grade: 'F' }] });
      expect(errors.some((e) => e.property === 'grades')).toBe(true);
    });

    it('fails the whole array when only one entry is invalid', async () => {
      const errors = await validateConfirm({
        coinIds: [UUID_A, UUID_B],
        grades: [
          { coinId: UUID_A, grade: 'F' },
          { coinId: UUID_B, grade: 'nope' },
        ],
      });
      expect(errors.some((e) => e.property === 'grades')).toBe(true);
    });

    it('rejects grades that is not an array', async () => {
      expect(
        (await validateConfirm({ coinIds: [UUID_A], grades: { coinId: UUID_A, grade: 'F' } })).some(
          (e) => e.property === 'grades',
        ),
      ).toBe(true);
      expect((await validateConfirm({ coinIds: [UUID_A], grades: 'F' })).some((e) => e.property === 'grades')).toBe(
        true,
      );
    });

    it(`passes with exactly ${IMPORT_MAX_ROWS} grade entries and fails with ${IMPORT_MAX_ROWS + 1}`, async () => {
      const ids = Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => uuidV4(i));
      const entries = ids.map((coinId) => ({ coinId, grade: 'G' }));
      expect(
        await validateConfirm({ coinIds: ids.slice(0, IMPORT_MAX_ROWS), grades: entries.slice(0, IMPORT_MAX_ROWS) }),
      ).toHaveLength(0);
      const over = await validateConfirm({ coinIds: ids.slice(0, IMPORT_MAX_ROWS), grades: entries });
      expect(over.some((e) => e.property === 'grades')).toBe(true);
    });
  });

  describe('details (run_20261212_220243)', () => {
    const hasDetailsError = (errors: Array<{ property: string }>) => errors.some((e) => e.property === 'details');

    it('passes without details and with an empty list (a web version without the new fields)', async () => {
      expect(await validateConfirm({ coinIds: [UUID_A] })).toHaveLength(0);
      expect(await validateConfirm({ coinIds: [UUID_A], details: [] })).toHaveLength(0);
    });

    it('passes with entries carrying any of the four optional values', async () => {
      expect(
        await validateConfirm({
          coinIds: [UUID_A, UUID_B],
          details: [
            { coinId: UUID_A, quantity: 3 },
            { coinId: UUID_B, pricePaid: '1450.00', currency: 'EUR', note: 'fair' },
          ],
        }),
      ).toHaveLength(0);
      expect(await validateConfirm({ coinIds: [UUID_A], details: [{ coinId: UUID_A }] })).toHaveLength(0);
    });

    it('builds nested instances', () => {
      const dto = plainToInstance(ConfirmImportDto, { coinIds: [UUID_A], details: [{ coinId: UUID_A, quantity: 2 }] });
      expect(dto.details?.[0]).toMatchObject({ coinId: UUID_A, quantity: 2 });
      expect(dto.details?.[0].constructor.name).not.toBe('Object');
    });

    it.each([
      ['a coinId that is not a UUID v4', { coinId: 'nope', quantity: 2 }],
      ['a missing coinId', { quantity: 2 }],
      ['quantity 0', { coinId: UUID_A, quantity: 0 }],
      ['quantity 10000', { coinId: UUID_A, quantity: 10000 }],
      ['a fractional quantity', { coinId: UUID_A, quantity: 1.5 }],
      ['a price with one decimal', { coinId: UUID_A, pricePaid: '5.5', currency: 'USD' }],
      ['a price above the maximum', { coinId: UUID_A, pricePaid: '100000000.00', currency: 'USD' }],
      ['a numeric price', { coinId: UUID_A, pricePaid: 5, currency: 'USD' }],
      ['a currency outside the list', { coinId: UUID_A, pricePaid: '5.00', currency: 'RUB' }],
      ['a note over 1000 characters', { coinId: UUID_A, note: 'x'.repeat(1001) }],
    ])('rejects %s', async (_label, entry) => {
      expect(hasDetailsError(await validateConfirm({ coinIds: [UUID_A], details: [entry] }))).toBe(true);
    });

    it.each([...OWNERSHIP_CURRENCIES])('accepts the currency %s', async (currency) => {
      expect(
        await validateConfirm({ coinIds: [UUID_A], details: [{ coinId: UUID_A, pricePaid: '1.00', currency }] }),
      ).toHaveLength(0);
    });

    it('accepts a note of exactly 1000 characters', async () => {
      expect(
        await validateConfirm({ coinIds: [UUID_A], details: [{ coinId: UUID_A, note: 'x'.repeat(1000) }] }),
      ).toHaveLength(0);
    });

    it('treats a null or blank note as absent, so nothing is cleared', async () => {
      expect(await validateConfirm({ coinIds: [UUID_A], details: [{ coinId: UUID_A, note: null }] })).toHaveLength(0);
      expect(await validateConfirm({ coinIds: [UUID_A], details: [{ coinId: UUID_A, note: '   ' }] })).toHaveLength(0);
    });

    it('accepts 2,000 entries and rejects 2,001', async () => {
      const ids = Array.from({ length: 2001 }, (_, i) => uuidV4(i));
      const entries = ids.map((coinId) => ({ coinId, quantity: 2 }));
      expect(await validateConfirm({ coinIds: ids.slice(0, 2000), details: entries.slice(0, 2000) })).toHaveLength(0);
      expect(hasDetailsError(await validateConfirm({ coinIds: ids.slice(0, 2000), details: entries }))).toBe(true);
    });

    it('rejects details that is not an array', async () => {
      expect(hasDetailsError(await validateConfirm({ coinIds: [UUID_A], details: { coinId: UUID_A } }))).toBe(true);
    });
  });
});

// ── submissions (run_20261211_063437) ────────────────────────────────────────

const validSubmission = {
  line: 2,
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: 'A',
  variety: 'Proof',
};

// The same options as the app's global ValidationPipe whitelist.
async function validateSubmission(overrides: Record<string, unknown>) {
  return validate(plainToInstance(ConfirmImportDto, { coinIds: [], submissions: [{ ...validSubmission, ...overrides }] }), {
    whitelist: true,
  });
}

const hasSubmissionError = (errors: Array<{ property: string }>) => errors.some((e) => e.property === 'submissions');

describe('ConfirmImportDto.submissions', () => {
  it('allows an empty coinIds list only when at least one submission is sent', async () => {
    expect(await validateConfirm({ coinIds: [], submissions: [validSubmission] })).toHaveLength(0);
    expect((await validateConfirm({ coinIds: [], submissions: [] })).some((e) => e.property === 'coinIds')).toBe(true);
    expect((await validateConfirm({ coinIds: [] })).some((e) => e.property === 'coinIds')).toBe(true);
  });

  it('still requires coinIds to be present when submissions are sent', async () => {
    const errors = await validateConfirm({ submissions: [validSubmission] });
    expect(errors.some((e) => e.property === 'coinIds')).toBe(true);
  });

  it('accepts coinIds together with submissions, and submissions: [] next to coinIds', async () => {
    expect(await validateConfirm({ coinIds: [UUID_A], submissions: [validSubmission] })).toHaveLength(0);
    expect(await validateConfirm({ coinIds: [UUID_A], submissions: [] })).toHaveLength(0);
  });

  it('builds ImportConfirmSubmissionDto instances', () => {
    const dto = plainToInstance(ConfirmImportDto, { coinIds: [], submissions: [validSubmission] });
    expect(dto.submissions?.[0]).toBeInstanceOf(ImportConfirmSubmissionDto);
  });

  it(`passes with ${IMPORT_MAX_SUBMISSIONS} submissions and rejects one more`, async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...validSubmission, line: i + 2 }));
    expect(await validateConfirm({ coinIds: [], submissions: many(IMPORT_MAX_SUBMISSIONS) })).toHaveLength(0);
    expect(hasSubmissionError(await validateConfirm({ coinIds: [], submissions: many(IMPORT_MAX_SUBMISSIONS + 1) }))).toBe(
      true,
    );
  });

  it('accepts years 1000 and current year + 1 and rejects 999, current year + 2 and a fraction', async () => {
    const maxYear = new Date().getFullYear() + 1;
    expect(await validateSubmission({ year: 1000 })).toHaveLength(0);
    expect(await validateSubmission({ year: maxYear })).toHaveLength(0);
    expect(hasSubmissionError(await validateSubmission({ year: 999 }))).toBe(true);
    expect(hasSubmissionError(await validateSubmission({ year: maxYear + 1 }))).toBe(true);
    expect(hasSubmissionError(await validateSubmission({ year: 1960.5 }))).toBe(true);
  });

  it.each([
    ['an empty country', { country: '' }],
    ['a whitespace-only country', { country: '   ' }],
    ['a missing country', { country: undefined }],
    ['an empty denomination', { denomination: '' }],
    ['a whitespace-only denomination', { denomination: '  \t ' }],
    ['a numeric denomination', { denomination: 1 }],
    ['line 0', { line: 0 }],
    ['a missing line', { line: undefined }],
    ['an unknown grade', { grade: 'MBC' }],
  ])('rejects %s', async (_label, overrides) => {
    expect(hasSubmissionError(await validateSubmission(overrides))).toBe(true);
  });

  it.each(COIN_GRADES.map((g) => [g]))('accepts the submission grade %s', async (grade) => {
    expect(await validateSubmission({ grade })).toHaveLength(0);
  });

  it('trims country and denomination', () => {
    const dto = plainToInstance(ImportConfirmSubmissionDto, {
      ...validSubmission,
      country: '  France ',
      denomination: ' 1 Franc  ',
    });
    expect(dto.country).toBe('France');
    expect(dto.denomination).toBe('1 Franc');
  });

  it('defaults an omitted mintMark and variety to empty strings and trims the given ones', () => {
    const bare = plainToInstance(ImportConfirmSubmissionDto, {
      line: 2,
      country: 'France',
      denomination: '1 Franc',
      year: 1960,
    });
    expect(bare.mintMark).toBe('');
    expect(bare.variety).toBe('');

    const padded = plainToInstance(ImportConfirmSubmissionDto, { ...validSubmission, mintMark: ' A ', variety: ' Proof ' });
    expect(padded.mintMark).toBe('A');
    expect(padded.variety).toBe('Proof');
  });

  it('strips any other property of a submission when whitelisting', async () => {
    const dto = plainToInstance(ConfirmImportDto, {
      coinIds: [],
      submissions: [{ ...validSubmission, name: 'From the file', title: 'x', status: 'approved', price: 5 }],
    });
    expect(await validate(dto, { whitelist: true })).toHaveLength(0);
    const submission = dto.submissions?.[0];
    for (const junk of ['name', 'title', 'status', 'price']) {
      expect(submission).not.toHaveProperty(junk);
    }
    expect(submission).toMatchObject(validSubmission);
  });

  describe('detail fields (run_20261212_220243)', () => {
    it('accepts quantity, price with currency and note, and keeps them through whitelisting', async () => {
      const dto = plainToInstance(ConfirmImportDto, {
        coinIds: [],
        submissions: [{ ...validSubmission, quantity: 4, pricePaid: '12.50', currency: 'GBP', note: 'gift' }],
      });
      expect(await validate(dto, { whitelist: true })).toHaveLength(0);
      expect(dto.submissions?.[0]).toMatchObject({ quantity: 4, pricePaid: '12.50', currency: 'GBP', note: 'gift' });
    });

    it.each([
      ['quantity 0', { quantity: 0 }],
      ['quantity 10000', { quantity: 10000 }],
      ['a price with three decimals', { pricePaid: '1.234', currency: 'USD' }],
      ['an unlisted currency', { pricePaid: '1.00', currency: 'RUB' }],
      ['a note over 1000 characters', { note: 'x'.repeat(1001) }],
    ])('rejects %s', async (_label, overrides) => {
      expect(hasSubmissionError(await validateSubmission(overrides))).toBe(true);
    });

    it('treats a null note as absent', async () => {
      expect(await validateSubmission({ note: null })).toHaveLength(0);
    });
  });
});

describe('ImportConfirmGradeDto', () => {
  it('validates a good entry and rejects a bad grade', async () => {
    expect(await validate(plainToInstance(ImportConfirmGradeDto, { coinId: UUID_A, grade: 'AU' }))).toHaveLength(0);
    const errors = await validate(plainToInstance(ImportConfirmGradeDto, { coinId: UUID_A, grade: 'EBC+' }));
    expect(errors.some((e) => e.property === 'grade')).toBe(true);
  });

  it('reports coinId errors on the coinId property', async () => {
    const errors = await validate(plainToInstance(ImportConfirmGradeDto, { coinId: 'x', grade: 'AU' }));
    expect(errors.some((e) => e.property === 'coinId')).toBe(true);
  });
});

describe('PreviewImportDto', () => {
  it('passes with no mapping and with a short string mapping', async () => {
    expect(await validate(plainToInstance(PreviewImportDto, {}))).toHaveLength(0);
    expect(await validate(plainToInstance(PreviewImportDto, { mapping: '{"year":0}' }))).toHaveLength(0);
  });

  it('fails when mapping is not a string', async () => {
    const errors = await validate(plainToInstance(PreviewImportDto, { mapping: { year: 0 } }));
    expect(errors.some((e) => e.property === 'mapping')).toBe(true);
  });

  it('fails when mapping is longer than 2000 characters and passes at exactly 2000', async () => {
    const tooLong = await validate(plainToInstance(PreviewImportDto, { mapping: 'x'.repeat(2001) }));
    expect(tooLong.some((e) => e.property === 'mapping')).toBe(true);
    const atLimit = await validate(plainToInstance(PreviewImportDto, { mapping: 'x'.repeat(2000) }));
    expect(atLimit).toHaveLength(0);
  });
});
