/**
 * Tests for: locales/en/set-new.ts and locales/es/set-new.ts (copy of the step 1 source lists)
 * Contract source: runs/run_20261212_092734/plan.md § Approach §7, § Interface Contract → Copy keys
 * Covers criteria: #21 (from runs/run_20261212_092734/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * The text is exactly the design's Copy table (note the typographic apostrophe in "You’ll"). The two keys
 * nothing uses any more are gone from both locales and both area files; the reused keys are still there.
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import enSetNew from '@/lib/i18n/locales/en/set-new';
import es from '@/lib/i18n/locales/es';
import esSetNew from '@/lib/i18n/locales/es/set-new';

function placeholders(text: string): string[] {
  return (text.match(/\{[A-Za-z]+\}/g) ?? []).sort();
}

const COPY: Record<string, { en: string; es: string }> = {
  'setNew.useChecklist': { en: 'Use this checklist', es: 'Usar esta lista' },
  'setNew.previewLabel': { en: 'Checklist preview', es: 'Vista previa de la lista' },
  'setNew.previewEmptyTitle': {
    en: 'Pick a checklist to see its coins',
    es: 'Elige una lista para ver sus monedas',
  },
  'setNew.previewEmptyBody': {
    en: 'You’ll see the years, mints and first coins here before you start.',
    es: 'Aquí verás los años, las cecas y las primeras monedas antes de empezar.',
  },
  'setNew.mintsOne': { en: '1 mint', es: '1 ceca' },
  'setNew.mintsMany': { en: '{n} mints', es: '{n} cecas' },
  'setNew.previewRetry': { en: 'Try again', es: 'Intentar de nuevo' },
};

const REMOVED = ['setNew.searchPublicLabel', 'setNew.searchPublicPlaceholder'];

const REUSED: Record<string, string> = {
  'setNew.chooseChecklist': 'Choose a checklist',
  'setNew.chooseCollectorSet': "Choose a collector's set",
  'setNew.eyebrowCanonical': 'Curated checklist',
  'setNew.previewHeading': "Coins you'll be tracking",
  'setNew.previewMore': '+ {count} more',
};

describe('set-new source lists copy', () => {
  it('defines the seven new keys with the exact EN and ES text in the merged dictionaries', () => {
    expect(Object.keys(COPY)).toHaveLength(7);
    for (const [key, text] of Object.entries(COPY)) {
      expect(en[key], `en ${key}`).toBe(text.en);
      expect(es[key], `es ${key}`).toBe(text.es);
    }
  });

  it('keeps the new keys in the set-new area files', () => {
    for (const [key, text] of Object.entries(COPY)) {
      expect((enSetNew as Record<string, string>)[key], `en ${key}`).toBe(text.en);
      expect((esSetNew as Record<string, string>)[key], `es ${key}`).toBe(text.es);
    }
  });

  it('uses the typographic apostrophe in "You’ll", not a straight one', () => {
    expect(en['setNew.previewEmptyBody']).toContain('You’ll');
    expect(en['setNew.previewEmptyBody']).not.toContain("You'll");
  });

  it('uses the same {placeholders} in en and es for every new key', () => {
    for (const key of Object.keys(COPY)) {
      expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
    }
    expect(placeholders(en['setNew.mintsMany'])).toEqual(['{n}']);
    expect(placeholders(en['setNew.mintsOne'])).toEqual([]);
    expect(placeholders(en['setNew.useChecklist'])).toEqual([]);
  });

  it('translates every new key into Spanish text that differs from the English', () => {
    for (const key of Object.keys(COPY)) {
      expect(es[key], key).not.toBe(en[key]);
    }
  });

  it('removes setNew.searchPublicLabel and setNew.searchPublicPlaceholder from both locales and both area files', () => {
    for (const key of REMOVED) {
      expect(en[key], `en ${key}`).toBeUndefined();
      expect(es[key], `es ${key}`).toBeUndefined();
      expect(Object.keys(enSetNew), `en area ${key}`).not.toContain(key);
      expect(Object.keys(esSetNew), `es area ${key}`).not.toContain(key);
    }
  });

  it('keeps the keys the lists reuse', () => {
    for (const [key, text] of Object.entries(REUSED)) {
      expect(en[key], key).toBe(text);
      expect(es[key], `es ${key}`).toBeDefined();
    }
  });

  it('keeps the set-new area files in key parity', () => {
    expect(Object.keys(esSetNew).sort()).toEqual(Object.keys(enSetNew).sort());
  });
});
