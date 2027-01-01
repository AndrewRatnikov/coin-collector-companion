/**
 * Tests for: seed/templates/lincoln-wheat-cents.v2.json
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Seed
 * Covers criteria: #21 (from prd.md)
 *
 * Reads the two committed template files; no database or network.
 *
 * CONTRACT_GAP: none.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Template {
  name: string;
  description: string;
  coins: Array<{ country: string; denomination: string; year: number; mintMark: string; variety: string }>;
}

function template(version: 'v1' | 'v2'): Template {
  const file = join(__dirname, '../../../seed/templates', `lincoln-wheat-cents.${version}.json`);
  return JSON.parse(readFileSync(file, 'utf-8')) as Template;
}

describe('lincoln-wheat-cents.v2.json', () => {
  it('keeps the name, so the seed updates the same checklist', () => {
    expect(template('v2').name).toBe('Lincoln Wheat Cents');
    expect(template('v2').name).toBe(template('v1').name);
  });

  it('has exactly the coins of v1, in the same order', () => {
    const coins = template('v2').coins;

    expect(coins).toHaveLength(142);
    expect(coins).toStrictEqual(template('v1').coins);
  });

  it('describes the years and only the varieties the file has, without claiming all', () => {
    const { description, coins } = template('v2');

    expect(description).not.toMatch(/every/i);
    expect(description).not.toMatch(/\ball\b/i);
    for (const named of ['1909', '1958', '1909 VDB', '1909-S VDB', '1922 No D', '1955 Doubled Die']) {
      expect(description).toContain(named);
    }
    expect(description).toMatch(/steel/i);
    expect([...new Set(coins.map((coin) => coin.variety).filter((variety) => variety !== ''))].sort()).toEqual([
      'Doubled Die',
      'No D',
      'Steel',
      'VDB',
    ]);
  });

  it('leaves the published v1 file as it was', () => {
    expect(template('v1').description).toBe(
      'Every Lincoln Wheat Cent year/mint-mark/variety combination minted 1909-1958.',
    );
  });
});
