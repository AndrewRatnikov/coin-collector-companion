/**
 * Tests for: CreateDataReportDto
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API (DTOs) and § Interface Contract → API module
 * Covers criteria: #2 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Exercises the real class-validator / class-transformer decorators (plainToInstance + validate), the same
 * convention as review-coin.dto.spec.ts. Every 400 message starts with its field name (the web's
 * `fieldErrorsFrom` matches on that prefix), so the tests check the property and the prefix, never the
 * exact text. The year ceiling is computed per validation, so one block fakes only `Date`.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ValidationError } from 'class-validator';
import { DATA_REPORT_CATEGORIES, dataReportMaxYear } from '@coin-collector/shared';
import { CreateDataReportDto } from './create-data-report.dto';

async function validateBody(body: unknown) {
  const instance = plainToInstance(CreateDataReportDto, body);
  return { instance, errors: await validate(instance) };
}

function errorOn(errors: ValidationError[], property: string): ValidationError | undefined {
  return errors.find((e) => e.property === property);
}

function messagesOn(errors: ValidationError[], property: string): string[] {
  return Object.values(errorOn(errors, property)?.constraints ?? {});
}

const URL_BASE = 'https://example.com/';

describe('CreateDataReportDto', () => {
  describe('category (R2)', () => {
    it.each([...DATA_REPORT_CATEGORIES])('accepts the key "%s" (with a note, which "other" needs)', async (category) => {
      const { errors } = await validateBody({ category, note: 'A note' });
      expect(errors).toHaveLength(0);
    });

    it('lists the nine keys in the contract order', () => {
      expect([...DATA_REPORT_CATEGORIES]).toEqual([
        'photo',
        'photo_licence',
        'mintage',
        'key_date',
        'year',
        'mint_mark',
        'specs',
        'duplicate',
        'other',
      ]);
    });

    it('rejects an unknown key, a label instead of a key, and a missing category', async () => {
      expect(errorOn((await validateBody({ category: 'bogus' })).errors, 'category')).toBeDefined();
      expect(errorOn((await validateBody({ category: 'Mintage' })).errors, 'category')).toBeDefined();
      expect(errorOn((await validateBody({})).errors, 'category')).toBeDefined();
    });

    it('starts the category message with the field name', async () => {
      const { errors } = await validateBody({ category: 'bogus' });
      for (const message of messagesOn(errors, 'category')) {
        expect(message.startsWith('category')).toBe(true);
      }
    });
  });

  describe('suggestedValue: mintage (R4)', () => {
    it.each(['0', '484000', '10000000000'])('accepts plain digits "%s"', async (value) => {
      const { errors } = await validateBody({ category: 'mintage', suggestedValue: value });
      expect(errors).toHaveLength(0);
    });

    it.each(['10000000001', '484,000', '484 000', '484.000', '1.5', '-5', 'abc', '12a'])(
      'rejects "%s"',
      async (value) => {
        const { errors } = await validateBody({ category: 'mintage', suggestedValue: value });
        const messages = messagesOn(errors, 'suggestedValue');
        expect(messages.length).toBeGreaterThan(0);
        for (const message of messages) {
          expect(message.startsWith('suggestedValue')).toBe(true);
        }
      },
    );
  });

  describe('suggestedValue: year (R4)', () => {
    it('accepts the lower bound 1700 and the current ceiling, rejects one outside either', async () => {
      const max = dataReportMaxYear();
      expect((await validateBody({ category: 'year', suggestedValue: '1700' })).errors).toHaveLength(0);
      expect((await validateBody({ category: 'year', suggestedValue: String(max) })).errors).toHaveLength(0);
      expect(errorOn((await validateBody({ category: 'year', suggestedValue: '1699' })).errors, 'suggestedValue')).toBeDefined();
      expect(
        errorOn((await validateBody({ category: 'year', suggestedValue: String(max + 1) })).errors, 'suggestedValue'),
      ).toBeDefined();
    });

    it.each(['19.43', '-1943', 'MCMXLIII', '1,943'])('rejects the non-digit text "%s"', async (value) => {
      const { errors } = await validateBody({ category: 'year', suggestedValue: value });
      expect(errorOn(errors, 'suggestedValue')).toBeDefined();
    });

    describe('the ceiling follows the clock, evaluated per validation', () => {
      const ALL_BUT_DATE = [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ] as const;

      afterEach(() => {
        jest.useRealTimers();
      });

      it('in 2026 the ceiling is 2027: 2027 passes and 2028 fails', async () => {
        jest.useFakeTimers({ now: new Date(2026, 5, 15), doNotFake: [...ALL_BUT_DATE] });

        expect((await validateBody({ category: 'year', suggestedValue: '2027' })).errors).toHaveLength(0);
        expect(errorOn((await validateBody({ category: 'year', suggestedValue: '2028' })).errors, 'suggestedValue')).toBeDefined();
      });

      it('in 2030 the ceiling is 2031: 2028 and 2031 pass and 2032 fails', async () => {
        jest.useFakeTimers({ now: new Date(2030, 5, 15), doNotFake: [...ALL_BUT_DATE] });

        expect((await validateBody({ category: 'year', suggestedValue: '2028' })).errors).toHaveLength(0);
        expect((await validateBody({ category: 'year', suggestedValue: '2031' })).errors).toHaveLength(0);
        expect(errorOn((await validateBody({ category: 'year', suggestedValue: '2032' })).errors, 'suggestedValue')).toBeDefined();
      });
    });
  });

  describe('suggestedValue: key_date, text categories and categories with no field (R4)', () => {
    it.each(['yes', 'no'])('accepts "%s" for key_date', async (value) => {
      expect((await validateBody({ category: 'key_date', suggestedValue: value })).errors).toHaveLength(0);
    });

    it.each(['Yes', 'true', 'maybe', '1'])('rejects "%s" for key_date', async (value) => {
      expect(errorOn((await validateBody({ category: 'key_date', suggestedValue: value })).errors, 'suggestedValue')).toBeDefined();
    });

    it.each([
      ['mint_mark', 60],
      ['specs', 120],
      ['duplicate', 500],
    ] as const)('%s accepts %d characters and rejects one more', async (category, limit) => {
      const atLimit = await validateBody({ category, suggestedValue: 'a'.repeat(limit) });
      const over = await validateBody({ category, suggestedValue: 'a'.repeat(limit + 1) });

      expect(atLimit.errors).toHaveLength(0);
      expect(errorOn(over.errors, 'suggestedValue')).toBeDefined();
    });

    it('measures the length after trimming', async () => {
      const { errors } = await validateBody({ category: 'mint_mark', suggestedValue: `  ${'a'.repeat(60)}  ` });
      expect(errors).toHaveLength(0);
    });

    it.each(['photo', 'photo_licence', 'other'] as const)(
      'rejects any non-empty value for %s, which has no field',
      async (category) => {
        const { errors } = await validateBody({ category, suggestedValue: 'x', note: 'A note' });
        const messages = messagesOn(errors, 'suggestedValue');
        expect(messages.length).toBeGreaterThan(0);
        expect(messages[0].startsWith('suggestedValue')).toBe(true);
      },
    );

    it('rejects a value that is not a string', async () => {
      expect(errorOn((await validateBody({ category: 'mintage', suggestedValue: 484000 })).errors, 'suggestedValue')).toBeDefined();
      expect(errorOn((await validateBody({ category: 'mint_mark', suggestedValue: ['D'] })).errors, 'suggestedValue')).toBeDefined();
    });
  });

  describe('suggestedValue: trimming and emptiness', () => {
    it('trims the value', async () => {
      const { instance, errors } = await validateBody({ category: 'key_date', suggestedValue: '  yes ' });
      expect(errors).toHaveLength(0);
      expect(instance.suggestedValue).toBe('yes');
    });

    it.each(['', '   '])('turns "%s" into no value, and a no-field category then passes', async (value) => {
      const { instance, errors } = await validateBody({ category: 'photo', suggestedValue: value });
      expect(errors).toHaveLength(0);
      expect(instance.suggestedValue).toBeUndefined();
    });

    it('treats an absent value as no value', async () => {
      const { instance, errors } = await validateBody({ category: 'mintage' });
      expect(errors).toHaveLength(0);
      expect(instance.suggestedValue).toBeUndefined();
    });
  });

  describe('sourceUrl (R6)', () => {
    it.each(['https://example.com/a?b=c', 'http://example.org', 'https://sub.example.co.uk/x'])(
      'accepts "%s"',
      async (value) => {
        expect((await validateBody({ category: 'photo', sourceUrl: value })).errors).toHaveLength(0);
      },
    );

    it.each(['ftp://example.com/file', 'https://localhost/x', 'example.com', 'javascript:alert(1)', 'https://', 'not a url'])(
      'rejects "%s" and starts the message with sourceUrl',
      async (value) => {
        const { errors } = await validateBody({ category: 'photo', sourceUrl: value });
        const messages = messagesOn(errors, 'sourceUrl');
        expect(messages.length).toBeGreaterThan(0);
        expect(messages.every((m) => m.startsWith('sourceUrl'))).toBe(true);
      },
    );

    it('accepts 500 characters and rejects 501', async () => {
      const pad = (n: number) => URL_BASE + 'a'.repeat(n - URL_BASE.length);
      expect(pad(500)).toHaveLength(500);

      expect((await validateBody({ category: 'photo', sourceUrl: pad(500) })).errors).toHaveLength(0);
      expect(errorOn((await validateBody({ category: 'photo', sourceUrl: pad(501) })).errors, 'sourceUrl')).toBeDefined();
    });

    it('trims, and treats an empty value as no link', async () => {
      const trimmed = await validateBody({ category: 'photo', sourceUrl: '  https://example.com/x  ' });
      const empty = await validateBody({ category: 'photo', sourceUrl: '   ' });

      expect(trimmed.errors).toHaveLength(0);
      expect(trimmed.instance.sourceUrl).toBe('https://example.com/x');
      expect(empty.errors).toHaveLength(0);
      expect(empty.instance.sourceUrl).toBeUndefined();
    });
  });

  describe('note (R7)', () => {
    it('is optional for every category but other', async () => {
      const { instance, errors } = await validateBody({ category: 'mintage' });
      expect(errors).toHaveLength(0);
      expect(instance.note).toBeUndefined();
    });

    it('trims the note, keeps its line breaks, and treats an empty one as no note', async () => {
      const trimmed = await validateBody({ category: 'mintage', note: '  line one\nline two  ' });
      const empty = await validateBody({ category: 'mintage', note: '   ' });

      expect(trimmed.errors).toHaveLength(0);
      expect(trimmed.instance.note).toBe('line one\nline two');
      expect(empty.errors).toHaveLength(0);
      expect(empty.instance.note).toBeUndefined();
    });

    it('accepts 1,000 characters after trimming and rejects 1,001', async () => {
      const atLimit = await validateBody({ category: 'mintage', note: `  ${'a'.repeat(1000)}  ` });
      const over = await validateBody({ category: 'mintage', note: 'a'.repeat(1001) });

      expect(atLimit.errors).toHaveLength(0);
      const messages = messagesOn(over.errors, 'note');
      expect(messages.length).toBeGreaterThan(0);
      expect(messages.every((m) => m.startsWith('note'))).toBe(true);
    });

    it('is required for other: absent, empty and blank notes all fail with a note message', async () => {
      for (const body of [{ category: 'other' }, { category: 'other', note: '' }, { category: 'other', note: '   ' }]) {
        const { errors } = await validateBody(body);
        const messages = messagesOn(errors, 'note');
        expect(messages.length).toBeGreaterThan(0);
        expect(messages.every((m) => m.startsWith('note'))).toBe(true);
      }
    });

    it('passes for other with a note, and the requirement does not leak to a different category', async () => {
      expect((await validateBody({ category: 'other', note: 'Tell us' })).errors).toHaveLength(0);
      expect(errorOn((await validateBody({ category: 'year' })).errors, 'note')).toBeUndefined();
    });

    it('rejects a note that is not a string', async () => {
      expect(errorOn((await validateBody({ category: 'mintage', note: 12 })).errors, 'note')).toBeDefined();
    });
  });
});
