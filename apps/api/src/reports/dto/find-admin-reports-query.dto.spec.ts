/**
 * Tests for: FindAdminReportsQueryDto
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API (DTOs), R21 of the brief
 * Covers criteria: #5 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * The admin list never answers 400 for a filter: an absent key keeps the class-field default ('open' / 'all')
 * and any value that is not a known filter (including an array from a repeated key) falls back to it.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DATA_REPORT_CATEGORIES, DATA_REPORT_STATUS_FILTERS } from '@coin-collector/shared';
import { FindAdminReportsQueryDto } from './find-admin-reports-query.dto';

async function parse(query: unknown) {
  const instance = plainToInstance(FindAdminReportsQueryDto, query);
  return { instance, errors: await validate(instance) };
}

describe('FindAdminReportsQueryDto', () => {
  describe('defaults', () => {
    it('is open and all when both keys are absent', async () => {
      const { instance, errors } = await parse({});
      expect(errors).toHaveLength(0);
      expect(instance.status).toBe('open');
      expect(instance.category).toBe('all');
    });

    it('defaults on a freshly constructed instance too', () => {
      const dto = new FindAdminReportsQueryDto();
      expect(dto.status).toBe('open');
      expect(dto.category).toBe('all');
    });

    it('keeps the default for the key that is absent while the other is given', async () => {
      const onlyStatus = await parse({ status: 'fixed' });
      const onlyCategory = await parse({ category: 'year' });

      expect(onlyStatus.instance).toMatchObject({ status: 'fixed', category: 'all' });
      expect(onlyCategory.instance).toMatchObject({ status: 'open', category: 'year' });
    });
  });

  describe('status', () => {
    it.each([...DATA_REPORT_STATUS_FILTERS])('keeps "%s"', async (status) => {
      expect((await parse({ status })).instance.status).toBe(status);
    });

    it.each([
      ['an unknown word', 'bogus'],
      ['a different case', 'Fixed'],
      ['an empty string', ''],
      ['a repeated key', ['fixed', 'all']],
      ['a number', 5],
      ['null', null],
    ])('falls back to open for %s and does not fail validation', async (_label, status) => {
      const { instance, errors } = await parse({ status });
      expect(errors).toHaveLength(0);
      expect(instance.status).toBe('open');
    });
  });

  describe('category', () => {
    it.each([...DATA_REPORT_CATEGORIES, 'all'])('keeps "%s"', async (category) => {
      expect((await parse({ category })).instance.category).toBe(category);
    });

    it.each([
      ['an unknown word', 'bogus'],
      ['a different case', 'Mintage'],
      ['an empty string', ''],
      ['a repeated key', ['mintage', 'year']],
      ['a number', 7],
      ['null', null],
    ])('falls back to all for %s and does not fail validation', async (_label, category) => {
      const { instance, errors } = await parse({ category });
      expect(errors).toHaveLength(0);
      expect(instance.category).toBe('all');
    });
  });
});
