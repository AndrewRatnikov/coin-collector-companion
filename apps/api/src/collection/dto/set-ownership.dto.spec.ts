/**
 * Tests for: SetOwnershipDto
 * Contract source: runs/run_20260720_142942/plan.md § Interface Contract (DTO: SetOwnershipDto)
 *                   runs/run_20261102_194108/plan.md § Interface Contract (API: PATCH /collection/:coinId)
 *                   runs/run_20261212_220243/plan.md § Interface Contract (API: PATCH /collection/:coinId)
 * Covers criteria: #2 (from runs/run_20260720_142942/prd.md); #5, #8 (from runs/run_20261102_194108/prd.md);
 *                   #1, #3, #4 (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Exercises the real class-validator decorators declared on SetOwnershipDto (no mocking
 * possible or needed — a pure validation class with no external dependencies).
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { COIN_GRADES, OWNERSHIP_CURRENCIES } from '@coin-collector/shared';
import { SetOwnershipDto } from './set-ownership.dto';

async function validateBody(body: unknown) {
  const instance = plainToInstance(SetOwnershipDto, body);
  return validate(instance);
}

async function failsOn(body: Record<string, unknown>, property: string) {
  const errors = await validateBody({ owned: true, ...body });
  return errors.some((e) => e.property === property);
}

describe('SetOwnershipDto (criterion #2)', () => {
  it('passes with owned: true', async () => {
    const errors = await validateBody({ owned: true });
    expect(errors).toHaveLength(0);
  });

  it('passes with owned: false', async () => {
    const errors = await validateBody({ owned: false });
    expect(errors).toHaveLength(0);
  });

  it('fails when owned is missing', async () => {
    const errors = await validateBody({});
    expect(errors.some((e) => e.property === 'owned')).toBe(true);
  });

  it('fails when owned is a string, not a boolean', async () => {
    const errors = await validateBody({ owned: 'true' });
    expect(errors.some((e) => e.property === 'owned')).toBe(true);
  });

  it('fails when owned is a number, not a boolean', async () => {
    const errors = await validateBody({ owned: 1 });
    expect(errors.some((e) => e.property === 'owned')).toBe(true);
  });

  it('fails when owned is null', async () => {
    const errors = await validateBody({ owned: null });
    expect(errors.some((e) => e.property === 'owned')).toBe(true);
  });
});

describe('SetOwnershipDto grade (criteria #5, #8 from run_20261102_194108)', () => {
  it.each([...COIN_GRADES])('passes with grade %s', async (grade) => {
    const errors = await validateBody({ owned: true, grade });
    expect(errors).toHaveLength(0);
  });

  it('passes with grade: null (clears the grade)', async () => {
    const errors = await validateBody({ owned: true, grade: null });
    expect(errors).toHaveLength(0);
  });

  it('passes with grade absent, and leaves dto.grade undefined (not null)', async () => {
    const instance = plainToInstance(SetOwnershipDto, { owned: true });
    const errors = await validate(instance);

    expect(errors).toHaveLength(0);
    expect(instance.grade).toBeUndefined();
  });

  it('keeps an explicit null as null, distinct from absent', async () => {
    const instance = plainToInstance(SetOwnershipDto, { owned: true, grade: null });

    expect(instance.grade).toBeNull();
  });

  it('passes with grade alongside owned: false (the service ignores it)', async () => {
    const errors = await validateBody({ owned: false, grade: 'VF' });
    expect(errors).toHaveLength(0);
  });

  it.each(['Proof', 'vf', 'Vf', 'MS65', '', ' VF', 'VF ', 'good'])('fails with grade %j', async (grade) => {
    const errors = await validateBody({ owned: true, grade });
    expect(errors.some((e) => e.property === 'grade')).toBe(true);
  });

  it('fails with a numeric grade', async () => {
    const errors = await validateBody({ owned: true, grade: 7 });
    expect(errors.some((e) => e.property === 'grade')).toBe(true);
  });

  it('fails with a boolean grade', async () => {
    const errors = await validateBody({ owned: true, grade: false });
    expect(errors.some((e) => e.property === 'grade')).toBe(true);
  });

  it('fails with an array grade', async () => {
    const errors = await validateBody({ owned: true, grade: ['VF'] });
    expect(errors.some((e) => e.property === 'grade')).toBe(true);
  });

  it('still fails on a missing owned even with a valid grade', async () => {
    const errors = await validateBody({ grade: 'VF' });
    expect(errors.some((e) => e.property === 'owned')).toBe(true);
    expect(errors.some((e) => e.property === 'grade')).toBe(false);
  });
});

describe('SetOwnershipDto quantity (run_20261212_220243)', () => {
  it.each([1, 2, 9999])('passes with quantity %s', async (quantity) => {
    expect(await failsOn({ quantity }, 'quantity')).toBe(false);
  });

  it.each([0, -1, 10000, 1.5, '3', true, null, [], NaN])('fails with quantity %j', async (quantity) => {
    expect(await failsOn({ quantity }, 'quantity')).toBe(true);
  });

  it('passes when absent', async () => {
    expect(await validateBody({ owned: true })).toHaveLength(0);
  });
});

describe('SetOwnershipDto pricePaid (run_20261212_220243)', () => {
  it.each(['0.00', '1450.00', '99999999.99', '5.50'])('passes with %s', async (pricePaid) => {
    expect(await failsOn({ pricePaid }, 'pricePaid')).toBe(false);
  });

  it('passes with null (clears the price)', async () => {
    expect(await failsOn({ pricePaid: null }, 'pricePaid')).toBe(false);
    expect(plainToInstance(SetOwnershipDto, { owned: true, pricePaid: null }).pricePaid).toBeNull();
  });

  it.each(['1450', '1450.5', '1.234', '-1.00', '100000000.00', '01.00', '1,450.00', '', ' 1.00', 'abc', 1450, 12.5])(
    'fails with %j',
    async (pricePaid) => {
      expect(await failsOn({ pricePaid }, 'pricePaid')).toBe(true);
    },
  );
});

describe('SetOwnershipDto currency (run_20261212_220243)', () => {
  it.each([...OWNERSHIP_CURRENCIES])('passes with %s', async (currency) => {
    expect(await failsOn({ currency }, 'currency')).toBe(false);
  });

  it('passes with null', async () => {
    expect(await failsOn({ currency: null }, 'currency')).toBe(false);
  });

  it.each(['usd', 'RUB', '', 'US', '$', 5, true])('fails with %j', async (currency) => {
    expect(await failsOn({ currency }, 'currency')).toBe(true);
  });
});

describe('SetOwnershipDto note (run_20261212_220243)', () => {
  it('passes with a short note, an empty one and null', async () => {
    expect(await failsOn({ note: 'hello' }, 'note')).toBe(false);
    expect(await failsOn({ note: '' }, 'note')).toBe(false);
    expect(await failsOn({ note: null }, 'note')).toBe(false);
  });

  it('accepts exactly 1000 characters and rejects 1001', async () => {
    expect(await failsOn({ note: 'x'.repeat(1000) }, 'note')).toBe(false);
    expect(await failsOn({ note: 'x'.repeat(1001) }, 'note')).toBe(true);
  });

  it('counts characters after clean-up: surrounding white space and CRLF do not count', async () => {
    expect(await failsOn({ note: `  ${'x'.repeat(1000)}  ` }, 'note')).toBe(false);
    expect(await failsOn({ note: `${'x'.repeat(999)}\r\n` }, 'note')).toBe(false);
    expect(await failsOn({ note: `${'x'.repeat(499)}\r\n${'y'.repeat(500)}` }, 'note')).toBe(false);
    expect(await failsOn({ note: `${'x'.repeat(499)}\r\n${'y'.repeat(500)}` + 'z' }, 'note')).toBe(true);
  });

  it('stores the cleaned note on the instance', () => {
    const instance = plainToInstance(SetOwnershipDto, { owned: true, note: '  a\r\nb  ' });
    expect(instance.note).toBe('a\nb');
  });

  it.each([5, true, [], {}])('fails with a non-string note %j', async (note) => {
    expect(await failsOn({ note }, 'note')).toBe(true);
  });
});

describe('SetOwnershipDto with owned: false', () => {
  it('still accepts the new fields (the service ignores them)', async () => {
    const errors = await validateBody({
      owned: false,
      quantity: 2,
      pricePaid: '1.00',
      currency: 'USD',
      note: 'x',
    });
    expect(errors).toHaveLength(0);
  });
});
