// @vitest-environment node
/**
 * Tests for: one brand name, "Coin Companion", in every user-facing string
 * Contract source: runs/run_20261128_165203/plan.md § Interface Contract → Locale strings (MODIFY),
 *                  Guard test: brand-name.test.ts (CREATE, Tester)
 * Covers criteria: #6, #7 (from prd.md)
 *
 * Reads the locale files and the web and API source with fs (paths from import.meta.url, no network) and
 * asserts that the old name "Coin Collector Companion" no longer appears. Test files, spec files and
 * generated/ directories are skipped: tests may name the old name to assert it is gone.
 *
 * CONTRACT_GAPs: none
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

const OLD_NAME = ['Coin Collector', 'Companion'].join(' ');
const NEW_NAME = 'Coin Companion';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_SRC = path.resolve(HERE, '..');
const API_SRC = path.resolve(HERE, '../../../api/src');
const LOCALES = path.join(WEB_SRC, 'lib/i18n/locales');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'generated' || entry.name === 'node_modules') continue;
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function isSourceFile(file: string): boolean {
  if (!/\.(ts|tsx)$/.test(file)) return false;
  return !/\.(test|spec|e2e-spec)\.(ts|tsx)$/.test(file);
}

function filesContainingOldName(files: string[]): string[] {
  return files.filter((file) => fs.readFileSync(file, 'utf8').includes(OLD_NAME));
}

describe('nav.brand', () => {
  it('is "Coin Companion" in English and Spanish (the name is not translated)', () => {
    expect(en['nav.brand']).toBe(NEW_NAME);
    expect(es['nav.brand']).toBe(NEW_NAME);
  });
});

describe('locale strings that name the product', () => {
  it('say "Coin Companion" in the privacy intro and the new-set checklist option', () => {
    expect(en['privacy.intro']).toBe('What Coin Companion keeps about you, and what it sends to other services.');
    expect(es['privacy.intro']).toBe('Qué guarda Coin Companion sobre ti y qué envía a otros servicios.');
    expect(en['setNew.optionCanonicalDescription']).toBe(
      'A complete series list maintained by Coin Companion. The easiest way to start.',
    );
    expect(es['setNew.optionCanonicalDescription']).toBe(
      'Una lista completa de una serie, mantenida por Coin Companion. La forma más fácil de empezar.',
    );
  });

  it('contain the old name in no value of either dictionary', () => {
    const values = [...Object.values(en), ...Object.values(es)].filter(
      (value): value is string => typeof value === 'string',
    );

    expect(values.length).toBeGreaterThan(100);
    expect(values.filter((value) => value.includes(OLD_NAME))).toEqual([]);
  });
});

describe('locale files on disk', () => {
  const files = ['en', 'es'].flatMap((locale) => walk(path.join(LOCALES, locale)).filter(isSourceFile));

  it('finds the locale files of both languages', () => {
    expect(files.some((f) => f.includes(`${path.sep}en${path.sep}common.ts`))).toBe(true);
    expect(files.some((f) => f.includes(`${path.sep}es${path.sep}common.ts`))).toBe(true);
    expect(files.length).toBeGreaterThan(10);
  });

  it('contain no "Coin Collector Companion"', () => {
    expect(filesContainingOldName(files).map((f) => path.relative(WEB_SRC, f))).toEqual([]);
  });
});

describe('web and API source', () => {
  it('finds source files in both apps (the walk is not vacuous)', () => {
    expect(walk(WEB_SRC).filter(isSourceFile).length).toBeGreaterThan(50);
    expect(walk(API_SRC).filter(isSourceFile).length).toBeGreaterThan(20);
  });

  it('has no "Coin Collector Companion" in any non-test .ts or .tsx file of apps/web/src', () => {
    // run_20261225_144813: the web manifest, and only it, uses the full name as the installed app's name.
    const exempt = path.join(WEB_SRC, 'app', 'manifest.ts');
    const files = walk(WEB_SRC)
      .filter(isSourceFile)
      .filter((f) => f !== exempt);
    expect(filesContainingOldName(files).map((f) => path.relative(WEB_SRC, f))).toEqual([]);
  });

  it('has no "Coin Collector Companion" in any non-test .ts file of apps/api/src', () => {
    expect(filesContainingOldName(walk(API_SRC).filter(isSourceFile)).map((f) => path.relative(API_SRC, f))).toEqual([]);
  });
});
