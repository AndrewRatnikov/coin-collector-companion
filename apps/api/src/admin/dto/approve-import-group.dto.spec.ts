/**
 * Tests for: ApproveImportGroupDto, FindAdminCoinsQueryDto.source
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (API: DTOs)
 * Covers criteria: #16, #17 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 */

import { ADMIN_COIN_SOURCES } from '@coin-collector/shared';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ApproveImportGroupDto } from './approve-import-group.dto';
import { FindAdminCoinsQueryDto } from './find-admin-coins-query.dto';

const approveErrors = async (body: unknown) =>
  (await validate(plainToInstance(ApproveImportGroupDto, body))).map((e) => e.property).sort();

describe('ApproveImportGroupDto', () => {
  it('accepts a country and a denomination', async () => {
    expect(await approveErrors({ country: 'Germany', denomination: '1 Mark' })).toEqual([]);
  });

  it('keeps the values exactly as sent (no trimming or case change)', () => {
    const dto = plainToInstance(ApproveImportGroupDto, { country: ' germany ', denomination: '1 MARK' });
    expect(dto.country).toBe(' germany ');
    expect(dto.denomination).toBe('1 MARK');
  });

  it('rejects missing, empty and non-string values', async () => {
    expect(await approveErrors({})).toEqual(['country', 'denomination']);
    expect(await approveErrors({ country: '', denomination: '1 Mark' })).toEqual(['country']);
    expect(await approveErrors({ country: 'Germany', denomination: 5 })).toEqual(['denomination']);
  });
});

describe('FindAdminCoinsQueryDto.source', () => {
  it('defaults to form', async () => {
    const dto = plainToInstance(FindAdminCoinsQueryDto, {});
    expect(dto.source).toBe('form');
    expect(await validate(dto)).toHaveLength(0);
  });

  it.each(ADMIN_COIN_SOURCES.map((s) => [s]))('accepts %s', async (source) => {
    const dto = plainToInstance(FindAdminCoinsQueryDto, { source });
    expect(dto.source).toBe(source);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects an unknown source', async () => {
    const errors = await validate(plainToInstance(FindAdminCoinsQueryDto, { source: 'scrape' }));
    expect(errors.map((e) => e.property)).toEqual(['source']);
  });
});
