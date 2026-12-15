/**
 * Tests for: ResolveDataReportDto
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API (DTOs) and § Interface Contract → API module
 * Covers criteria: #6 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Exercises the real decorators (plainToInstance + validate). The rule "no reply when reopening" is NOT here:
 * the service needs to see a present-but-empty reply, so it lives in ReportsService.resolve (see
 * reports.service.spec.ts). This file also pins that the DTO lets `{ status: 'open', reply }` through.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ValidationError } from 'class-validator';
import { DATA_REPORT_STATUSES } from '@coin-collector/shared';
import { ResolveDataReportDto } from './resolve-data-report.dto';

async function validateBody(body: unknown) {
  const instance = plainToInstance(ResolveDataReportDto, body);
  return { instance, errors: await validate(instance) };
}

function errorOn(errors: ValidationError[], property: string): ValidationError | undefined {
  return errors.find((e) => e.property === property);
}

describe('ResolveDataReportDto', () => {
  describe('status', () => {
    it.each([...DATA_REPORT_STATUSES])('accepts "%s"', async (status) => {
      expect((await validateBody({ status })).errors).toHaveLength(0);
    });

    it('rejects an unknown status, a different case and a missing status, with a status message', async () => {
      for (const body of [{ status: 'closed' }, { status: 'Fixed' }, {}]) {
        const { errors } = await validateBody(body);
        const messages = Object.values(errorOn(errors, 'status')?.constraints ?? {});
        expect(messages.length).toBeGreaterThan(0);
        expect(messages.every((m) => m.startsWith('status'))).toBe(true);
      }
    });
  });

  describe('reply', () => {
    it('is optional', async () => {
      const { instance, errors } = await validateBody({ status: 'fixed' });
      expect(errors).toHaveLength(0);
      expect(instance.reply).toBeUndefined();
    });

    it('trims surrounding whitespace and keeps line breaks inside', async () => {
      const { instance, errors } = await validateBody({ status: 'fixed', reply: '  Done.\nThanks  ' });
      expect(errors).toHaveLength(0);
      expect(instance.reply).toBe('Done.\nThanks');
    });

    it('accepts exactly 1,000 characters and rejects 1,001, with a reply message', async () => {
      const atLimit = await validateBody({ status: 'wont_fix', reply: 'a'.repeat(1000) });
      const over = await validateBody({ status: 'wont_fix', reply: 'a'.repeat(1001) });

      expect(atLimit.errors).toHaveLength(0);
      const messages = Object.values(errorOn(over.errors, 'reply')?.constraints ?? {});
      expect(messages.length).toBeGreaterThan(0);
      expect(messages.every((m) => m.startsWith('reply'))).toBe(true);
    });

    it('measures the limit after trimming', async () => {
      const { errors } = await validateBody({ status: 'fixed', reply: ` ${'a'.repeat(1000)} ` });
      expect(errors).toHaveLength(0);
    });

    it('leaves a blank reply as an empty string for the service to turn into null', async () => {
      const { instance, errors } = await validateBody({ status: 'fixed', reply: '   ' });
      expect(errors).toHaveLength(0);
      expect(instance.reply).toBe('');
    });

    it('lets null through untouched (the service decides)', async () => {
      const { instance, errors } = await validateBody({ status: 'open', reply: null });
      expect(errors).toHaveLength(0);
      expect(instance.reply).toBeNull();
    });

    it('rejects a reply that is not a string', async () => {
      expect(errorOn((await validateBody({ status: 'fixed', reply: 42 })).errors, 'reply')).toBeDefined();
      expect(errorOn((await validateBody({ status: 'fixed', reply: ['x'] })).errors, 'reply')).toBeDefined();
    });

    it('does not reject status open with a reply: the service owns that rule', async () => {
      const { instance, errors } = await validateBody({ status: 'open', reply: 'x' });
      expect(errors).toHaveLength(0);
      expect(instance.reply).toBe('x');
    });
  });
});
