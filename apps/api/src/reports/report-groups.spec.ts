/**
 * Tests for: report-groups (toAdminDataReportCoin, toAdminDataReport, groupReportsByCoin)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API (report-groups.ts) and § Interface Contract → API module
 * Covers criteria: #5 (from prd.md), R22 and R24 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * Pure functions, no mocks. The privacy rule is the point of the mapping tests: the response coin is built field
 * by field, so no image URL and no submitter id can reach it, whatever the row carries.
 */

import type { AdminReportCoinRow, AdminReportRow } from './report-groups';
import { groupReportsByCoin, toAdminDataReport, toAdminDataReportCoin } from './report-groups';

const SUBMITTER_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

function makeCoinRow(overrides: Partial<AdminReportCoinRow> = {}): AdminReportCoinRow {
  return {
    id: 'coin-a',
    country: 'USA',
    denomination: '1 Cent',
    year: 1943,
    mintMark: 'D',
    variety: 'Steel',
    name: 'Lincoln Wheat Cent',
    mintage: 217660000,
    isKeyDate: false,
    diameterMm: 19.05,
    weightG: 2.7,
    thicknessMm: null,
    material: 'Zinc-coated steel',
    obverseImageUrl: 'https://img.example.com/secret-obverse.jpg',
    reverseImageUrl: null,
    combinedImageUrl: null,
    submittedByUserId: null,
    ...overrides,
  };
}

function makeRow(overrides: Partial<AdminReportRow> = {}): AdminReportRow {
  return {
    id: 'report-1',
    category: 'mintage',
    suggestedValue: '484000',
    shownValue: '4840000',
    sourceUrl: 'https://example.com/source',
    note: 'The mintage is wrong',
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    resolvedAt: null,
    user: { email: 'reporter@example.com' },
    coin: makeCoinRow(),
    ...overrides,
  };
}

describe('toAdminDataReportCoin', () => {
  it('maps the identity and value fields unchanged', () => {
    const coin = toAdminDataReportCoin(makeCoinRow());

    expect(coin).toMatchObject({
      id: 'coin-a',
      country: 'USA',
      denomination: '1 Cent',
      year: 1943,
      mintMark: 'D',
      variety: 'Steel',
      name: 'Lincoln Wheat Cent',
      mintage: 217660000,
      isKeyDate: false,
      diameterMm: 19.05,
      weightG: 2.7,
      thicknessMm: null,
      material: 'Zinc-coated steel',
    });
  });

  it('turns the three image URLs into photo booleans', () => {
    const none = toAdminDataReportCoin(
      makeCoinRow({ obverseImageUrl: null, reverseImageUrl: null, combinedImageUrl: null }),
    );
    const both = toAdminDataReportCoin(
      makeCoinRow({ obverseImageUrl: 'https://a.example/o.jpg', reverseImageUrl: 'https://a.example/r.jpg' }),
    );
    const combinedOnly = toAdminDataReportCoin(
      makeCoinRow({ obverseImageUrl: null, reverseImageUrl: null, combinedImageUrl: 'https://a.example/c.jpg' }),
    );

    expect(none.photos).toEqual({ obverse: false, reverse: false, combined: false });
    expect(both.photos).toEqual({ obverse: true, reverse: true, combined: false });
    expect(combinedOnly.photos).toEqual({ obverse: false, reverse: false, combined: true });
  });

  it('sets userSubmitted from the submitter column and never returns the id', () => {
    const fromFixtures = toAdminDataReportCoin(makeCoinRow({ submittedByUserId: null }));
    const submitted = toAdminDataReportCoin(makeCoinRow({ submittedByUserId: SUBMITTER_ID }));

    expect(fromFixtures.userSubmitted).toBe(false);
    expect(submitted.userSubmitted).toBe(true);
    expect(submitted).not.toHaveProperty('submittedByUserId');
    expect(JSON.stringify(submitted)).not.toContain(SUBMITTER_ID);
  });

  it('never carries an image URL into the result', () => {
    const coin = toAdminDataReportCoin(
      makeCoinRow({
        obverseImageUrl: 'https://img.example.com/secret-obverse.jpg',
        reverseImageUrl: 'https://img.example.com/secret-reverse.jpg',
        combinedImageUrl: 'https://img.example.com/secret-combined.jpg',
      }),
    );

    expect(coin).not.toHaveProperty('obverseImageUrl');
    expect(coin).not.toHaveProperty('reverseImageUrl');
    expect(coin).not.toHaveProperty('combinedImageUrl');
    expect(JSON.stringify(coin)).not.toContain('secret-');
  });

  it('drops a field the row happens to carry beyond the contract (it is not a spread)', () => {
    const row = { ...makeCoinRow(), internalNote: 'do not leak' };

    expect(toAdminDataReportCoin(row)).not.toHaveProperty('internalNote');
  });
});

describe('toAdminDataReport', () => {
  it('copies the report fields and replaces the user relation with reporterEmail', () => {
    const resolvedAt = new Date('2026-12-05T08:00:00.000Z');
    const report = toAdminDataReport(
      makeRow({ status: 'fixed', reply: 'Fixed in fixtures', resolvedAt, user: { email: 'someone@example.com' } }),
    );

    expect(report).toEqual({
      id: 'report-1',
      category: 'mintage',
      suggestedValue: '484000',
      shownValue: '4840000',
      sourceUrl: 'https://example.com/source',
      note: 'The mintage is wrong',
      status: 'fixed',
      reply: 'Fixed in fixtures',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      resolvedAt,
      reporterEmail: 'someone@example.com',
    });
  });

  it('has no user, coin, userId or resolvedById key', () => {
    const report = toAdminDataReport(makeRow());

    expect(report).not.toHaveProperty('user');
    expect(report).not.toHaveProperty('coin');
    expect(report).not.toHaveProperty('userId');
    expect(report).not.toHaveProperty('resolvedById');
  });

  it('follows the row: another reporter and another category give another result', () => {
    const report = toAdminDataReport(
      makeRow({ id: 'report-9', category: 'other', suggestedValue: null, shownValue: null, user: { email: 'z@example.com' } }),
    );

    expect(report.id).toBe('report-9');
    expect(report.category).toBe('other');
    expect(report.suggestedValue).toBeNull();
    expect(report.reporterEmail).toBe('z@example.com');
  });
});

describe('groupReportsByCoin', () => {
  it('returns no groups for no rows', () => {
    expect(groupReportsByCoin([])).toEqual([]);
  });

  it('groups by coin id and keeps the input order (oldest first) inside a group', () => {
    const groups = groupReportsByCoin([
      makeRow({ id: 'r1', createdAt: new Date('2026-01-01T00:00:00Z'), coin: makeCoinRow({ id: 'coin-b' }) }),
      makeRow({ id: 'r2', createdAt: new Date('2026-01-02T00:00:00Z'), coin: makeCoinRow({ id: 'coin-a' }) }),
      makeRow({ id: 'r3', createdAt: new Date('2026-01-03T00:00:00Z'), coin: makeCoinRow({ id: 'coin-b' }) }),
    ]);

    expect(groups).toHaveLength(2);
    const b = groups.find((g) => g.coin.id === 'coin-b');
    const a = groups.find((g) => g.coin.id === 'coin-a');
    expect(b?.reports.map((r) => r.id)).toEqual(['r1', 'r3']);
    expect(a?.reports.map((r) => r.id)).toEqual(['r2']);
  });

  it('orders groups by their first report createdAt, oldest first', () => {
    const groups = groupReportsByCoin([
      makeRow({ id: 'r1', createdAt: new Date('2026-01-01T00:00:00Z'), coin: makeCoinRow({ id: 'coin-z' }) }),
      makeRow({ id: 'r2', createdAt: new Date('2026-01-02T00:00:00Z'), coin: makeCoinRow({ id: 'coin-a' }) }),
      makeRow({ id: 'r3', createdAt: new Date('2026-01-03T00:00:00Z'), coin: makeCoinRow({ id: 'coin-m' }) }),
    ]);

    expect(groups.map((g) => g.coin.id)).toEqual(['coin-z', 'coin-a', 'coin-m']);
  });

  it('breaks a createdAt tie by coin id ascending, whatever the input order', () => {
    const same = new Date('2026-03-03T03:03:03Z');
    const forward = groupReportsByCoin([
      makeRow({ id: 'r1', createdAt: same, coin: makeCoinRow({ id: 'coin-a' }) }),
      makeRow({ id: 'r2', createdAt: same, coin: makeCoinRow({ id: 'coin-b' }) }),
    ]);
    const backward = groupReportsByCoin([
      makeRow({ id: 'r2', createdAt: same, coin: makeCoinRow({ id: 'coin-b' }) }),
      makeRow({ id: 'r1', createdAt: same, coin: makeCoinRow({ id: 'coin-a' }) }),
    ]);

    expect(forward.map((g) => g.coin.id)).toEqual(['coin-a', 'coin-b']);
    expect(backward.map((g) => g.coin.id)).toEqual(['coin-a', 'coin-b']);
  });

  it('uses the group first report, not a later one, to place the group', () => {
    // coin-b's first report is the oldest overall; its second report is newer than coin-a's only report
    const groups = groupReportsByCoin([
      makeRow({ id: 'r1', createdAt: new Date('2026-01-01T00:00:00Z'), coin: makeCoinRow({ id: 'coin-b' }) }),
      makeRow({ id: 'r2', createdAt: new Date('2026-01-02T00:00:00Z'), coin: makeCoinRow({ id: 'coin-a' }) }),
      makeRow({ id: 'r3', createdAt: new Date('2026-01-09T00:00:00Z'), coin: makeCoinRow({ id: 'coin-b' }) }),
    ]);

    expect(groups.map((g) => g.coin.id)).toEqual(['coin-b', 'coin-a']);
  });

  it('maps every group coin and report through the explicit mappers', () => {
    const groups = groupReportsByCoin([
      makeRow({
        id: 'r1',
        coin: makeCoinRow({ id: 'coin-a', submittedByUserId: SUBMITTER_ID }),
        user: { email: 'first@example.com' },
      }),
      makeRow({ id: 'r2', coin: makeCoinRow({ id: 'coin-a' }), user: { email: 'second@example.com' } }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].coin.userSubmitted).toBe(true);
    expect(groups[0].coin.photos).toEqual({ obverse: true, reverse: false, combined: false });
    expect(groups[0].reports.map((r) => r.reporterEmail)).toEqual(['first@example.com', 'second@example.com']);
    expect(JSON.stringify(groups)).not.toContain(SUBMITTER_ID);
    expect(JSON.stringify(groups)).not.toContain('secret-obverse');
    for (const report of groups[0].reports) {
      expect(report).not.toHaveProperty('coin');
      expect(report).not.toHaveProperty('user');
    }
  });
});
