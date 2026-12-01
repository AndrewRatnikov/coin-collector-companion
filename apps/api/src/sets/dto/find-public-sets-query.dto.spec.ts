/**
 * Tests for: FindPublicSetsQueryDto
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract → API: GET /api/v1/sets/public (DTO)
 * Covers criteria: #1, #4 (from runs/run_20261130_224602/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Exercises the real class-validator decorators on the DTO, no mocking. Defaults come from class-field
 * initializers (page 1, limit 20, sort 'newest'); q and origin stay undefined when absent.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DEFAULT_PUBLIC_SET_SORT, PUBLIC_SET_ORIGINS, PUBLIC_SET_SORTS } from '@coin-collector/shared';
import { FindPublicSetsQueryDto } from './find-public-sets-query.dto';

async function validateQuery(query: unknown) {
  const instance = plainToInstance(FindPublicSetsQueryDto, query);
  return validate(instance);
}

describe('FindPublicSetsQueryDto', () => {
  describe('defaults (criterion #1)', () => {
    it('applies page 1, limit 20 and sort newest to an empty query, with q and origin undefined', async () => {
      const instance = plainToInstance(FindPublicSetsQueryDto, {});

      expect(instance.page).toBe(1);
      expect(instance.limit).toBe(20);
      expect(instance.sort).toBe('newest');
      expect(instance.sort).toBe(DEFAULT_PUBLIC_SET_SORT);
      expect(instance.q).toBeUndefined();
      expect(instance.origin).toBeUndefined();
      expect(await validate(instance)).toHaveLength(0);
    });

    it('keeps explicit values instead of the defaults', () => {
      const instance = plainToInstance(FindPublicSetsQueryDto, { page: '3', limit: '50', sort: 'name_asc', q: 'x', origin: 'blank' });

      expect(instance.page).toBe(3);
      expect(instance.limit).toBe(50);
      expect(instance.sort).toBe('name_asc');
      expect(instance.q).toBe('x');
      expect(instance.origin).toBe('blank');
    });
  });

  describe('page and limit keep their behaviour (criterion #1)', () => {
    it('coerces numeric strings', async () => {
      const errors = await validateQuery({ page: '2', limit: '10' });
      expect(errors).toHaveLength(0);
    });

    it.each([{ page: '0' }, { page: '-1' }, { limit: '0' }, { page: 'abc' }, { limit: '1.5' }])('fails with %j', async (query) => {
      const errors = await validateQuery(query);
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('q (criterion #1)', () => {
    it.each(['wheat', '  spaced  ', '', '   '])('accepts the string %j', async (q) => {
      const errors = await validateQuery({ q });
      expect(errors).toHaveLength(0);
    });

    it('rejects a repeated q (an array)', async () => {
      const errors = await validateQuery({ q: ['a', 'b'] });
      expect(errors.some((e) => e.property === 'q')).toBe(true);
    });
  });

  describe('origin (criteria #1, #4)', () => {
    it.each([...PUBLIC_SET_ORIGINS])('accepts origin %s', async (origin) => {
      const errors = await validateQuery({ origin });
      expect(errors).toHaveLength(0);
    });

    it.each(['other', 'Checklist', 'BLANK', '', 'canonical'])('rejects origin %j', async (origin) => {
      const errors = await validateQuery({ origin });
      expect(errors.some((e) => e.property === 'origin')).toBe(true);
    });
  });

  describe('sort (criteria #1, #4)', () => {
    it.each([...PUBLIC_SET_SORTS])('accepts sort %s', async (sort) => {
      const errors = await validateQuery({ sort });
      expect(errors).toHaveLength(0);
    });

    it.each(['oldest', 'NEWEST', 'name_desc', '', 'coins_asc'])('rejects sort %j', async (sort) => {
      const errors = await validateQuery({ sort });
      expect(errors.some((e) => e.property === 'sort')).toBe(true);
    });

    it('rejects a bad sort even when origin is valid, and reports only the bad key', async () => {
      const errors = await validateQuery({ origin: 'blank', sort: 'oldest' });
      expect(errors.map((e) => e.property)).toEqual(['sort']);
    });
  });
});
