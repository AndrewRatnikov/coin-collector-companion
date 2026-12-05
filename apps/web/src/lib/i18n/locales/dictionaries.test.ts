/**
 * Tests for: locales/en, locales/es
 * Contract source: runs/run_20260726_221855/plan.md § Interface Contract → Module: locale dictionaries
 *                   runs/run_20260728_071525/plan.md § Interface Contract → apps/web/src/lib/i18n/locales/dictionaries.test.ts
 *                   runs/run_20261110_062926/plan.md § Interface Contract → dictionaries.test.ts
 *                   runs/run_20261117_063301/plan.md § Interface Contract → Locale files
 *                   runs/run_20261120_215525/plan.md § Interface Contract → Locale files
 *                   runs/run_20261120_225014/plan.md § Interface Contract → i18n
 *                   runs/run_20261123_220432/plan.md § Interface Contract → Dictionaries: privacy.analyticsBody
 *                   runs/run_20261129_232630/plan.md § Interface Contract → Copy keys (browse-sets area, en and es)
 *                   runs/run_20261130_224602/plan.md § Interface Contract → Copy keys
 *                   runs/run_20261202_211025/plan.md § Interface Contract → i18n (MODIFY)
 *                   runs/run_20261203_215929/plan.md § Interface Contract → Copy (exact strings from the brief)
 * Covers criteria: #1, #2, #5 (from prd.md), plus #6, #7 of run_20261110_062926
 *                  and #3, #19 of run_20261117_063301, and #15 of run_20261120_215525,
 *                  and #14 of run_20261120_225014, and #7 of run_20261123_220432,
 *                  and #15 of run_20261129_232630, and #27 of run_20261130_224602,
 *                  and #23, #24 of run_20261202_211025,
 *                  and #18 of run_20261203_215929
 *
 * Note: key-parity between en/es is also enforced at compile time, per area, by each
 * es/<area>.ts's `Record<keyof typeof en<Area>, string>` annotation and for the whole
 * dictionary by es/index.ts's `Record<MessageKey, string>`. This runtime
 * check is a redundant, independently-falsifiable guard against a build-time
 * regression (e.g. an `as any` cast slipping past the compiler).
 *
 * run_20260728_071525: nav.canonicalSets/nav.publicSets are updated to Title Case
 * ("Canonical Sets"/"Public Sets") per plan.md's Interface Contract for
 * dictionaries.test.ts — this is the only change to this file. Every other locked
 * assertion below stays byte-identical to the prior run.
 *
 * run_20261110_062926: the dictionaries are split into per-area files. Two tests are
 * added at the end (key-count sum, prefix placement); the existing assertions are untouched.
 *
 * run_20261112_212821: 'notFound' is added to the common area's allowed prefixes (the only change).
 *
 * run_20261117_063301: the landing area is added (AREA_PREFIXES, EN_AREAS, ES_AREAS), and a new block
 * covers common.serverWaking, the removed landing.waking and the removed home.* keys. Existing
 * assertions are untouched.
 *
 * run_20261120_215525: the want-list area is added (AREA_PREFIXES, EN_AREAS, ES_AREAS) and a new block
 * pins its keys, copy and placeholders. Existing assertions are untouched.
 *
 * run_20261120_225014: the privacy area is added (AREA_PREFIXES, EN_AREAS, ES_AREAS) and a new block
 * pins its eight keys, the footer.privacy key and the copy. Existing assertions are untouched.
 *
 * run_20261123_220432: a new block at the end pins the corrected privacy.analyticsBody copy. Existing
 * assertions are untouched.
 *
 * run_20261129_232630: a new block at the end pins the My sets search, filter, no-match and strip copy
 * and asserts dashboard.yourSets is gone. Existing assertions are untouched.
 *
 * run_20261130_224602: a new block at the end pins the 21 canonicalSets.* and 23 publicSets.* keys of the
 * sets lists brief (exact English and Spanish text). Existing assertions are untouched.
 *
 * run_20261202_211025: 'googleSignIn' and 'authCallback' join AREA_PREFIXES.account; the privacy block's
 * "exactly the eight contract keys" becomes the ten keys (adds privacy.googleHeading and
 * privacy.googleBody), an expected change, not a regression; a new block at the end pins the Google
 * sign-in copy in both locales.
 *
 * run_20261203_215929: a new block at the end pins the 22 coinDetail.* keys and the two ui.coin.* keys of
 * the two-sided coins brief (exact English and Spanish text) and asserts coinDetail.placeholderCaption is gone.
 * Existing assertions are untouched.
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import enAccount from '@/lib/i18n/locales/en/account';
import enAddCoins from '@/lib/i18n/locales/en/add-coins';
import enBrowseSets from '@/lib/i18n/locales/en/browse-sets';
import enCatalog from '@/lib/i18n/locales/en/catalog';
import enCollection from '@/lib/i18n/locales/en/collection';
import enCommon from '@/lib/i18n/locales/en/common';
import enGlossary from '@/lib/i18n/locales/en/glossary';
import enGrades from '@/lib/i18n/locales/en/grades';
import enLanding from '@/lib/i18n/locales/en/landing';
import enPrivacy from '@/lib/i18n/locales/en/privacy';
import enSetNew from '@/lib/i18n/locales/en/set-new';
import enSets from '@/lib/i18n/locales/en/sets';
import enWantList from '@/lib/i18n/locales/en/want-list';
import es from '@/lib/i18n/locales/es';
import esAccount from '@/lib/i18n/locales/es/account';
import esAddCoins from '@/lib/i18n/locales/es/add-coins';
import esBrowseSets from '@/lib/i18n/locales/es/browse-sets';
import esCatalog from '@/lib/i18n/locales/es/catalog';
import esCollection from '@/lib/i18n/locales/es/collection';
import esCommon from '@/lib/i18n/locales/es/common';
import esGlossary from '@/lib/i18n/locales/es/glossary';
import esGrades from '@/lib/i18n/locales/es/grades';
import esLanding from '@/lib/i18n/locales/es/landing';
import esPrivacy from '@/lib/i18n/locales/es/privacy';
import esSetNew from '@/lib/i18n/locales/es/set-new';
import esSets from '@/lib/i18n/locales/es/sets';
import esWantList from '@/lib/i18n/locales/es/want-list';

const AREA_PREFIXES: Record<string, readonly string[]> = {
  common: ['nav', 'footer', 'languageSwitcher', 'home', 'common', 'ui', 'notFound'],
  account: ['login', 'signup', 'forgotPassword', 'resetPassword', 'settings', 'googleSignIn', 'authCallback'],
  catalog: ['catalog', 'coinDetail', 'submitCoinForm', 'submissionConfirmation', 'mySubmissions', 'admin'],
  sets: ['setPage', 'setEditor', 'setAlbum', 'setProgress', 'missingList'],
  'set-new': ['setNew'],
  'add-coins': ['addCoins'],
  'browse-sets': ['dashboard', 'publicSets', 'publicSetDetail', 'canonicalSets', 'canonicalSetDetail'],
  collection: ['collection', 'import'],
  grades: ['grade'],
  glossary: ['glossary'],
  landing: ['landing'],
  'want-list': ['wantList'],
  privacy: ['privacy'],
};

const EN_AREAS: Record<string, object> = {
  common: enCommon,
  account: enAccount,
  catalog: enCatalog,
  sets: enSets,
  'set-new': enSetNew,
  'add-coins': enAddCoins,
  'browse-sets': enBrowseSets,
  collection: enCollection,
  grades: enGrades,
  glossary: enGlossary,
  landing: enLanding,
  'want-list': enWantList,
  privacy: enPrivacy,
};

const ES_AREAS: Record<string, object> = {
  common: esCommon,
  account: esAccount,
  catalog: esCatalog,
  sets: esSets,
  'set-new': esSetNew,
  'add-coins': esAddCoins,
  'browse-sets': esBrowseSets,
  collection: esCollection,
  grades: esGrades,
  glossary: esGlossary,
  landing: esLanding,
  'want-list': esWantList,
  privacy: esPrivacy,
};

function placeholders(text: string): string[] {
  return (text.match(/\{[A-Za-z]+\}/g) ?? []).sort();
}

describe('locale dictionaries', () => {
  describe('criterion 2: en/es key parity', () => {
    it('has an identical key set in en and es', () => {
      expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    });

    it('has a non-empty string value for every key in both locales', () => {
      for (const key of Object.keys(en)) {
        expect(typeof en[key]).toBe('string');
        expect(en[key].length).toBeGreaterThan(0);
        expect(typeof es[key]).toBe('string');
        expect(es[key].length).toBeGreaterThan(0);
      }
    });
  });

  describe('criteria #1, #5: required keys from the Interface Contract exist', () => {
    it.each([
      'nav.catalog',
      'nav.canonicalSets',
      'nav.publicSets',
      'nav.dashboard',
      'nav.collection',
      'nav.logOut',
      'nav.logIn',
      'common.somethingWentWrong',
      'languageSwitcher.english',
      'languageSwitcher.spanish',
    ])('defines "%s" in en', (key) => {
      expect(en[key]).toBeDefined();
    });
  });

  describe('criterion 1: en values match the exact current UI copy (no behavior drift)', () => {
    it('keeps the nav labels byte-identical to the pre-i18n hardcoded strings', () => {
      expect(en['nav.catalog']).toBe('Catalog');
      expect(en['nav.canonicalSets']).toBe('Canonical Sets');
      expect(en['nav.publicSets']).toBe('Public Sets');
      expect(en['nav.dashboard']).toBe('Dashboard');
      expect(en['nav.collection']).toBe('Collection');
      expect(en['nav.logOut']).toBe('Log out');
      expect(en['nav.logIn']).toBe('Log in');
    });

    it('keeps the shared fallback error copy byte-identical to the pre-i18n hardcoded string', () => {
      expect(en['common.somethingWentWrong']).toBe('Something went wrong. Please try again.');
    });

    it('keeps the language switcher labels as plain English/Spanish names', () => {
      expect(en['languageSwitcher.english']).toBe('English');
      expect(en['languageSwitcher.spanish']).toBe('Spanish');
    });
  });

  describe('area files: no key is defined in two areas', () => {
    it.each([
      ['en', EN_AREAS, en],
      ['es', ES_AREAS, es],
    ] as const)('%s: area key counts sum to the merged key count', (_locale, areas, merged) => {
      const sum = Object.values(areas).reduce((total, area) => total + Object.keys(area).length, 0);
      expect(Object.keys(areas).sort()).toEqual(Object.keys(AREA_PREFIXES).sort());
      expect(Object.keys(merged).length).toBeGreaterThan(0);
      expect(sum).toBe(Object.keys(merged).length);
    });
  });

  describe('area files: every key sits in the area that owns its prefix', () => {
    it.each([
      ['en', EN_AREAS],
      ['es', ES_AREAS],
    ] as const)('%s: every key prefix is listed for its area', (_locale, areas) => {
      expect(Object.keys(areas).sort()).toEqual(Object.keys(AREA_PREFIXES).sort());
      for (const [area, dict] of Object.entries(areas)) {
        const keys = Object.keys(dict);
        expect(keys.length).toBeGreaterThan(0);
        const misplaced = keys.filter((key) => !AREA_PREFIXES[area].includes(key.split('.')[0]));
        expect(misplaced, `keys in ${area} with a prefix owned by another area`).toEqual([]);
      }
    });
  });

  describe('run_20261117_063301 criterion 3: common.serverWaking replaces landing.waking', () => {
    it('defines common.serverWaking with the exact EN and ES text', () => {
      expect(en['common.serverWaking']).toBe('Waking the server. This can take up to a minute on the first visit.');
      expect(es['common.serverWaking']).toBe(
        'Despertando el servidor. En la primera visita puede tardar hasta un minuto.',
      );
    });

    it('keeps common.serverWaking in the common area files', () => {
      expect((enCommon as Record<string, string>)['common.serverWaking']).toBe(en['common.serverWaking']);
      expect((esCommon as Record<string, string>)['common.serverWaking']).toBe(es['common.serverWaking']);
    });

    it('does not define landing.waking in either locale or in the landing files', () => {
      expect(en['landing.waking']).toBeUndefined();
      expect(es['landing.waking']).toBeUndefined();
      expect(Object.keys(enLanding)).not.toContain('landing.waking');
      expect(Object.keys(esLanding)).not.toContain('landing.waking');
    });
  });

  describe('run_20261117_063301 criterion 19: landing area and home.* cleanup', () => {
    it('has the same landing keys in en and es', () => {
      expect(Object.keys(esLanding).sort()).toEqual(Object.keys(enLanding).sort());
      expect(Object.keys(enLanding).length).toBeGreaterThan(50);
    });

    it('uses the same {placeholders} in en and es for every landing key', () => {
      const enMap = enLanding as Record<string, string>;
      const esMap = esLanding as Record<string, string>;
      for (const key of Object.keys(enMap)) {
        expect(placeholders(esMap[key]), `placeholders of ${key}`).toEqual(placeholders(enMap[key]));
      }
    });

    it('merges the landing area into the full dictionaries with the brief copy', () => {
      expect(en['landing.headline']).toBe('See what you’re still missing.');
      expect(en['landing.ctaPrimary']).toBe('Create a free account');
      expect(en['landing.ctaSecondary']).toBe('Browse checklists');
      expect(en['landing.metaDescription']).toBe(
        'Free checklists for coin collectors. Mark what you own and see what you’re still missing.',
      );
      expect(es['landing.headline']).not.toBe(en['landing.headline']);
    });

    it('keeps home.accountDeletedNotice and drops the keys the old home page used', () => {
      expect(en['home.accountDeletedNotice']).toBeDefined();
      expect(es['home.accountDeletedNotice']).toBeDefined();
      for (const key of [
        'home.title',
        'home.eyebrow',
        'home.headline',
        'home.paragraph',
        'home.browseCatalogue',
        'home.browseCanonical',
        'home.browsePublic',
        'home.coinsUnit',
        'home.setsUnit',
      ]) {
        expect(en[key], `en ${key}`).toBeUndefined();
        expect(es[key], `es ${key}`).toBeUndefined();
      }
    });

    it('never claims a catalogue size in thousands', () => {
      for (const [key, value] of Object.entries(en)) {
        expect(value, key).not.toMatch(/thousands of coins/i);
      }
      for (const [key, value] of Object.entries(es)) {
        expect(value, key).not.toMatch(/miles de monedas/i);
      }
    });
  });

  describe('run_20261120_215525 criterion 15: want-list area', () => {
    const KEYS = [
      'wantList.title',
      'wantList.subtitle',
      'wantList.printButton',
      'wantList.downloadCsv',
      'wantList.sectionMissing',
      'wantList.sectionUpgrade',
      'wantList.upgradeNote',
      'wantList.nothingMissing',
      'wantList.nothingWanted',
      'wantList.plain',
      'wantList.keyLegend',
      'wantList.whichSets',
      'wantList.loadingLabel',
      'wantList.errorTitle',
      'wantList.errorBody',
      'wantList.retry',
      'wantList.noSets',
      'wantList.newSetLink',
      'wantList.allSetsLink',
    ];

    it('has exactly the contract keys in both want-list files', () => {
      expect(Object.keys(enWantList).sort()).toEqual([...KEYS].sort());
      expect(Object.keys(esWantList).sort()).toEqual([...KEYS].sort());
    });

    it('merges every want-list key into the full dictionaries', () => {
      for (const key of KEYS) {
        expect(en[key], `en ${key}`).toBe((enWantList as Record<string, string>)[key]);
        expect(es[key], `es ${key}`).toBe((esWantList as Record<string, string>)[key]);
      }
    });

    it('uses the same {placeholders} in en and es for every want-list key', () => {
      const enMap = enWantList as Record<string, string>;
      const esMap = esWantList as Record<string, string>;
      for (const key of KEYS) {
        expect(placeholders(esMap[key]), `placeholders of ${key}`).toEqual(placeholders(enMap[key]));
      }
      expect(placeholders(enMap['wantList.subtitle'])).toEqual(['{k}', '{m}', '{n}']);
    });

    it('has the exact EN copy of the page text the tests and the backlog rely on', () => {
      expect(en['wantList.title']).toBe('Want list');
      expect(en['wantList.subtitle']).toBe('Across your {n} sets · {m} missing · {k} to upgrade');
      expect(en['wantList.nothingWanted']).toBe('Nothing missing across your sets.');
      expect(en['wantList.whichSets']).toBe('Which sets?');
      expect(en['wantList.allSetsLink']).toBe('Want list for all your sets');
      expect(en['wantList.newSetLink']).toBe('Create a set');
    });

    it('translates the want-list copy into Spanish', () => {
      expect(es['wantList.title']).toBe('Lista de faltantes');
      expect(es['wantList.whichSets']).toBe('¿Qué colecciones?');
      for (const key of ['wantList.title', 'wantList.whichSets', 'wantList.nothingWanted', 'wantList.noSets']) {
        expect(es[key], key).not.toBe(en[key]);
      }
    });
  });

  describe('run_20261120_225014 criterion 14 (updated by run_20261202_211025): privacy area', () => {
    const KEYS = [
      'privacy.title',
      'privacy.intro',
      'privacy.storedHeading',
      'privacy.storedBody',
      'privacy.googleHeading',
      'privacy.googleBody',
      'privacy.errorsHeading',
      'privacy.errorsBody',
      'privacy.analyticsHeading',
      'privacy.analyticsBody',
    ];

    it('has exactly the ten contract keys in both privacy files', () => {
      expect(Object.keys(enPrivacy).sort()).toEqual([...KEYS].sort());
      expect(Object.keys(esPrivacy).sort()).toEqual([...KEYS].sort());
    });

    it('merges every privacy key into the full dictionaries', () => {
      for (const key of KEYS) {
        expect(en[key], `en ${key}`).toBe((enPrivacy as Record<string, string>)[key]);
        expect(es[key], `es ${key}`).toBe((esPrivacy as Record<string, string>)[key]);
      }
    });

    it('has the exact EN headings and a Spanish translation that differs from them', () => {
      expect(en['privacy.title']).toBe('Privacy');
      expect(en['privacy.storedHeading']).toBe('What the app stores');
      expect(en['privacy.errorsHeading']).toBe('Error reports');
      expect(en['privacy.analyticsHeading']).toBe('Visit counts');
      expect(es['privacy.title']).toBe('Privacidad');
      expect(es['privacy.storedHeading']).toBe('Qué guarda la app');
      for (const key of KEYS) {
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('names Sentry and PostHog and says no cookies in the right sections', () => {
      expect(en['privacy.errorsBody']).toContain('Sentry');
      expect(en['privacy.analyticsBody']).toContain('PostHog');
      expect(en['privacy.analyticsBody']).toContain('cookies');
      expect(es['privacy.errorsBody']).toContain('Sentry');
      expect(es['privacy.analyticsBody']).toContain('PostHog');
      expect(es['privacy.analyticsBody']).toContain('cookies');
    });

    it('defines footer.privacy in the common area, EN and ES', () => {
      expect(en['footer.privacy']).toBe('Privacy');
      expect(es['footer.privacy']).toBe('Privacidad');
      expect((enCommon as Record<string, string>)['footer.privacy']).toBe('Privacy');
      expect((esCommon as Record<string, string>)['footer.privacy']).toBe('Privacidad');
    });
  });

  describe('run_20261123_220432: privacy copy names catalog_no_results', () => {
    it('EN says catalog searches that find nothing are counted and the text is cut to 40 characters', () => {
      const body = en['privacy.analyticsBody'];

      expect(body).toContain('catalog searches that find nothing');
      expect(body).toContain('40 characters');
      expect(body).not.toContain('or searches');
      expect(body).toContain('PostHog');
      expect(body).toContain('cookies');
    });

    it('ES says the same in Spanish', () => {
      const body = es['privacy.analyticsBody'];

      expect(body).toContain('búsquedas en el catálogo sin resultados');
      expect(body).toContain('40 caracteres');
      expect(body).not.toContain('ni tus búsquedas');
      expect(body).toContain('PostHog');
      expect(body).toContain('cookies');
    });

    it('the area files carry the same corrected text as the merged dictionaries', () => {
      expect((enPrivacy as Record<string, string>)['privacy.analyticsBody']).toContain('40 characters');
      expect((esPrivacy as Record<string, string>)['privacy.analyticsBody']).toContain('40 caracteres');
    });
  });

  describe('run_20261129_232630 criterion 15: My sets search, filters, no-match and strip copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'dashboard.searchLabel': { en: 'Search your sets', es: 'Buscar en tus colecciones' },
      'dashboard.searchPlaceholder': { en: 'Search your sets', es: 'Buscar en tus colecciones' },
      'dashboard.filterGroupLabel': { en: 'Filter by progress', es: 'Filtrar por progreso' },
      'dashboard.filterAll': { en: 'All', es: 'Todas' },
      'dashboard.filterInProgress': { en: 'In progress', es: 'En curso' },
      'dashboard.filterComplete': { en: 'Complete', es: 'Completas' },
      'dashboard.filterEmpty': { en: 'Empty', es: 'Vacías' },
      'dashboard.badgeNoCoins': { en: 'No coins yet', es: 'Aún sin monedas' },
      'dashboard.noMatchTitle': { en: 'No sets match “{query}”', es: 'Ninguna colección coincide con “{query}”' },
      'dashboard.noMatchBody': {
        en: 'Try fewer words, or look in all {n} sets.',
        es: 'Prueba con menos palabras o busca entre las {n} colecciones.',
      },
      'dashboard.noMatchClear': { en: 'Clear search and filter', es: 'Borrar búsqueda y filtro' },
      'dashboard.noGroupTitle': { en: 'No sets in this group', es: 'No hay colecciones en este grupo' },
      'dashboard.noGroupShowAll': { en: 'Show all sets', es: 'Ver todas las colecciones' },
      'dashboard.stripMissing': { en: '{n} coins missing', es: 'Faltan {n} monedas' },
      'dashboard.stripMissingOne': { en: '1 coin missing', es: 'Falta 1 moneda' },
      'dashboard.stripClosest': { en: 'Closest: {name} · {n} to go', es: 'Más cerca: {name} · faltan {n}' },
      'dashboard.resultsStatus': {
        en: 'Showing {n} of {total} sets',
        es: 'Mostrando {n} de {total} colecciones',
      },
    };

    it('defines every new key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps the new keys in the browse-sets area files', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect((enBrowseSets as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esBrowseSets as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every new key', () => {
      for (const key of Object.keys(COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['dashboard.noMatchTitle'])).toEqual(['{query}']);
      expect(placeholders(en['dashboard.resultsStatus'])).toEqual(['{n}', '{total}']);
      expect(placeholders(en['dashboard.stripClosest'])).toEqual(['{name}', '{n}']);
      expect(placeholders(en['dashboard.stripMissingOne'])).toEqual([]);
    });

    it('translates the filter and status labels into Spanish', () => {
      for (const key of [
        'dashboard.filterInProgress',
        'dashboard.filterComplete',
        'dashboard.filterEmpty',
        'dashboard.badgeNoCoins',
        'dashboard.noGroupTitle',
        'dashboard.resultsStatus',
      ]) {
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('removes dashboard.yourSets from both locales and both area files', () => {
      expect(en['dashboard.yourSets']).toBeUndefined();
      expect(es['dashboard.yourSets']).toBeUndefined();
      expect(Object.keys(enBrowseSets)).not.toContain('dashboard.yourSets');
      expect(Object.keys(esBrowseSets)).not.toContain('dashboard.yourSets');
    });
  });

  describe('run_20261130_224602 criterion 27: canonical and public sets lists copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'canonicalSets.countOne': { en: '1 checklist', es: '1 colección' },
      'canonicalSets.countMany': { en: '{n} checklists', es: '{n} colecciones' },
      'canonicalSets.searchLabel': { en: 'Search checklists', es: 'Buscar colecciones' },
      'canonicalSets.searchPlaceholder': {
        en: 'Search checklists, e.g. Morgan',
        es: 'Buscar colecciones, p. ej. Morgan',
      },
      'canonicalSets.filterGroupLabel': { en: 'Filter by size', es: 'Filtrar por tamaño' },
      'canonicalSets.filterAll': { en: 'All', es: 'Todas' },
      'canonicalSets.filterSmall': { en: 'Up to 25 coins', es: 'Hasta 25 monedas' },
      'canonicalSets.filterMedium': { en: '26–100', es: '26–100' },
      'canonicalSets.filterLarge': { en: 'Over 100', es: 'Más de 100' },
      'canonicalSets.sortLabel': { en: 'Sort', es: 'Ordenar' },
      'canonicalSets.sortName': { en: 'Name A–Z', es: 'Nombre A–Z' },
      'canonicalSets.sortMostCoins': { en: 'Most coins', es: 'Más monedas' },
      'canonicalSets.sortFewestCoins': { en: 'Fewest coins', es: 'Menos monedas' },
      'canonicalSets.coinCountOne': { en: '1 coin', es: '1 moneda' },
      'canonicalSets.coinCountMany': { en: '{n} coins', es: '{n} monedas' },
      'canonicalSets.showing': { en: 'Showing {n} of {total}', es: 'Mostrando {n} de {total}' },
      'canonicalSets.noMatchTitle': {
        en: 'No checklists match “{query}”',
        es: 'Ninguna colección coincide con “{query}”',
      },
      'canonicalSets.noMatchBody': {
        en: 'Try fewer words, or look in all {n} checklists.',
        es: 'Prueba con menos palabras o busca entre las {n} colecciones.',
      },
      'canonicalSets.noMatchClear': { en: 'Clear search and filter', es: 'Borrar búsqueda y filtro' },
      'canonicalSets.noGroupTitle': {
        en: 'No checklists of this size',
        es: 'No hay colecciones de este tamaño',
      },
      'canonicalSets.noGroupShowAll': { en: 'Show all checklists', es: 'Ver todas las colecciones' },
      'publicSets.countOne': { en: '1 set', es: '1 colección' },
      'publicSets.countMany': { en: '{n} sets', es: '{n} colecciones' },
      'publicSets.searchLabel': { en: 'Search public sets', es: 'Buscar colecciones públicas' },
      'publicSets.searchPlaceholder': {
        en: 'Search public sets by name',
        es: 'Buscar colecciones públicas por nombre',
      },
      'publicSets.filterGroupLabel': { en: 'Filter by origin', es: 'Filtrar por origen' },
      'publicSets.filterAll': { en: 'All', es: 'Todas' },
      'publicSets.filterChecklist': { en: 'Based on a checklist', es: 'Basadas en una colección canónica' },
      'publicSets.filterCollector': {
        en: 'Cloned from a collector’s set',
        es: 'Clonadas de la colección de un coleccionista',
      },
      'publicSets.filterBlank': { en: 'Started blank', es: 'Empezadas en blanco' },
      'publicSets.sortLabel': { en: 'Sort', es: 'Ordenar' },
      'publicSets.sortNewest': { en: 'Newest first', es: 'Más recientes primero' },
      'publicSets.sortMostCoins': { en: 'Most coins', es: 'Más monedas' },
      'publicSets.sortName': { en: 'Name A–Z', es: 'Nombre A–Z' },
      'publicSets.coinCountOne': { en: '1 coin', es: '1 moneda' },
      'publicSets.coinCountMany': { en: '{n} coins', es: '{n} monedas' },
      'publicSets.showing': {
        en: 'Showing {from}–{to} of {total}',
        es: 'Mostrando {from}–{to} de {total}',
      },
      'publicSets.prevShort': { en: 'Prev', es: 'Ant.' },
      'publicSets.nextShort': { en: 'Next', es: 'Sig.' },
      'publicSets.noMatchTitle': {
        en: 'No sets match “{query}”',
        es: 'Ninguna colección coincide con “{query}”',
      },
      'publicSets.noMatchBody': {
        en: 'Try fewer words, or look in all {n} public sets.',
        es: 'Prueba con menos palabras o busca entre las {n} colecciones públicas.',
      },
      'publicSets.noMatchClear': { en: 'Clear search and filter', es: 'Borrar búsqueda y filtro' },
      'publicSets.noGroupTitle': {
        en: 'No public sets in this group',
        es: 'No hay colecciones públicas en este grupo',
      },
      'publicSets.noGroupShowAll': { en: 'Show all sets', es: 'Ver todas las colecciones' },
    };

    it('covers 21 canonicalSets keys and 23 publicSets keys', () => {
      expect(Object.keys(COPY).filter((key) => key.startsWith('canonicalSets.'))).toHaveLength(21);
      expect(Object.keys(COPY).filter((key) => key.startsWith('publicSets.'))).toHaveLength(23);
    });

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps every key in the browse-sets area files', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect((enBrowseSets as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esBrowseSets as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of Object.keys(COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['canonicalSets.countMany'])).toEqual(['{n}']);
      expect(placeholders(en['canonicalSets.showing'])).toEqual(['{n}', '{total}']);
      expect(placeholders(en['canonicalSets.noMatchTitle'])).toEqual(['{query}']);
      expect(placeholders(en['publicSets.showing'])).toEqual(['{from}', '{to}', '{total}'].sort());
      expect(placeholders(en['publicSets.noMatchBody'])).toEqual(['{n}']);
      expect(placeholders(en['publicSets.countOne'])).toEqual([]);
    });

    it('translates the labels that differ between the languages', () => {
      for (const key of [
        'canonicalSets.searchLabel',
        'canonicalSets.filterGroupLabel',
        'canonicalSets.filterLarge',
        'canonicalSets.sortFewestCoins',
        'publicSets.filterCollector',
        'publicSets.sortNewest',
        'publicSets.showing',
        'publicSets.noGroupTitle',
      ]) {
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('uses curly quotes in the no-match titles and the en dash in the ranges', () => {
      expect(en['canonicalSets.noMatchTitle']).toContain('“{query}”');
      expect(en['publicSets.noMatchTitle']).toContain('“{query}”');
      expect(en['publicSets.filterCollector']).toContain('collector’s');
      expect(en['publicSets.showing']).toContain('{from}–{to}');
      expect(en['canonicalSets.filterMedium']).toBe('26–100');
    });
  });

  describe('run_20261202_211025 criteria #23, #24: Continue with Google copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'googleSignIn.continue': { en: 'Continue with Google', es: 'Continuar con Google' },
      'googleSignIn.divider': { en: 'or', es: 'o' },
      'authCallback.signingIn': { en: 'Signing you in…', es: 'Iniciando sesión…' },
      'login.googleErrorCancelled': {
        en: 'Google sign-in was cancelled. You can try again or log in with your email.',
        es: 'Se canceló el inicio de sesión con Google. Puedes intentarlo de nuevo o iniciar sesión con tu correo.',
      },
      'login.googleErrorState': {
        en: 'Your Google sign-in expired or was started in another window. Please try again.',
        es: 'Tu inicio de sesión con Google caducó o se inició en otra ventana. Inténtalo de nuevo.',
      },
      'login.googleErrorUnverified': {
        en: "Your Google account's email isn't verified, so we can't use it to sign you in.",
        es: 'El correo de tu cuenta de Google no está verificado, así que no podemos usarlo para iniciar sesión.',
      },
      'login.googleErrorFailed': {
        en: "We couldn't sign you in with Google. Please try again.",
        es: 'No pudimos iniciar tu sesión con Google. Inténtalo de nuevo.',
      },
      'login.googleErrorUnknown': {
        en: 'Something went wrong signing you in. Please try again.',
        es: 'Algo salió mal al iniciar tu sesión. Inténtalo de nuevo.',
      },
      'settings.signedInWithGoogle': { en: 'Signed in with Google', es: 'Sesión iniciada con Google' },
      'settings.setPasswordTitle': { en: 'Set a password', es: 'Crear una contraseña' },
      'settings.setPasswordSubmit': { en: 'Set password', es: 'Crear contraseña' },
      'settings.setPasswordSuccess': {
        en: 'Password set. You can now also log in with your email and this password.',
        es: 'Contraseña creada. Ahora también puedes iniciar sesión con tu correo y esta contraseña.',
      },
      'settings.deleteAccountEmailLabel': { en: 'Your account email', es: 'El correo de tu cuenta' },
      'settings.deleteAccountWrongEmail': {
        en: "That email doesn't match your account.",
        es: 'Ese correo no coincide con tu cuenta.',
      },
    };

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps every key in the account area files', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect((enAccount as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esAccount as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key (none are expected)', () => {
      for (const key of Object.keys(COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
    });

    it('uses the Google-mandated wording for the button', () => {
      expect(en['googleSignIn.continue']).toBe('Continue with Google');
      expect(es['googleSignIn.continue']).not.toBe(en['googleSignIn.continue']);
    });

    it('pins the privacy copy: Google shares name, email and account id, only email and id are stored', () => {
      expect(en['privacy.googleBody']).toBe(
        'If you sign in with Google, Google shares your name, your email address and your Google account id with us. We store only the email and the account id.',
      );
      expect(es['privacy.googleBody']).toBe(
        'Si inicias sesión con Google, Google nos comparte tu nombre, tu correo y el id de tu cuenta de Google. Solo guardamos el correo y el id de la cuenta.',
      );
      expect(en['privacy.googleHeading']).toBe('Signing in with Google');
      expect(es['privacy.googleHeading']).toBe('Iniciar sesión con Google');
    });

    it('corrects privacy.storedBody to mention the password hash "if you set one" and the Google account id', () => {
      expect(en['privacy.storedBody']).toBe(
        'Your account email, a hash of your password if you set one, your Google account id if you sign in with Google, the sets you build, and the coins you mark as owned with their grades. Nothing else.',
      );
      expect(es['privacy.storedBody']).toContain('un hash de tu contraseña si creaste una');
      expect(es['privacy.storedBody']).toContain('el id de tu cuenta de Google si inicias sesión con Google');
    });
  });

  describe('run_20261203_215929 criterion 18: two-sided coins copy', () => {
    const CATALOG_COPY: Record<string, { en: string; es: string }> = {
      'coinDetail.obverseAlt': { en: 'Obverse of {coin}', es: 'Anverso de {coin}' },
      'coinDetail.reverseAlt': { en: 'Reverse of {coin}', es: 'Reverso de {coin}' },
      'coinDetail.obversePlaceholderAlt': {
        en: 'Obverse of {coin}, no photo yet',
        es: 'Anverso de {coin}, sin foto todavía',
      },
      'coinDetail.reversePlaceholderAlt': {
        en: 'Reverse of {coin}, no photo yet',
        es: 'Reverso de {coin}, sin foto todavía',
      },
      'coinDetail.bothSidesAlt': { en: 'Obverse and reverse of {coin}', es: 'Anverso y reverso de {coin}' },
      'coinDetail.showObverse': { en: 'Show obverse', es: 'Mostrar anverso' },
      'coinDetail.showReverse': { en: 'Show reverse', es: 'Mostrar reverso' },
      'coinDetail.viewLarger': { en: 'View larger', es: 'Ver más grande' },
      'coinDetail.viewObverseLarger': { en: 'View obverse larger', es: 'Ver anverso más grande' },
      'coinDetail.viewReverseLarger': { en: 'View reverse larger', es: 'Ver reverso más grande' },
      'coinDetail.viewBothLarger': { en: 'View both sides larger', es: 'Ver ambas caras más grandes' },
      'coinDetail.imagesAttributionPrefix': { en: 'Images:', es: 'Imágenes:' },
      'coinDetail.noSidePhoto': { en: 'No photo of this side yet.', es: 'Todavía no hay foto de esta cara.' },
      'coinDetail.lightboxLabelObverse': { en: 'Obverse, {coin}', es: 'Anverso, {coin}' },
      'coinDetail.lightboxLabelReverse': { en: 'Reverse, {coin}', es: 'Reverso, {coin}' },
      'coinDetail.lightboxLabelBoth': { en: 'Obverse and reverse, {coin}', es: 'Anverso y reverso, {coin}' },
      'coinDetail.lightboxClose': { en: 'Close', es: 'Cerrar' },
      'coinDetail.lightboxPrevious': { en: 'Previous side', es: 'Cara anterior' },
      'coinDetail.lightboxNext': { en: 'Next side', es: 'Cara siguiente' },
      'coinDetail.lightboxPreviousShort': { en: 'Previous', es: 'Anterior' },
      'coinDetail.lightboxNextShort': { en: 'Next', es: 'Siguiente' },
      'coinDetail.lightboxCounter': { en: '{n} of {total}', es: '{n} de {total}' },
    };

    const COMMON_COPY: Record<string, { en: string; es: string }> = {
      'ui.coin.showObverseOf': { en: 'Show obverse of {coin}', es: 'Mostrar anverso de {coin}' },
      'ui.coin.showReverseOf': { en: 'Show reverse of {coin}', es: 'Mostrar reverso de {coin}' },
    };

    it('covers 22 coinDetail keys and 2 ui.coin keys', () => {
      expect(Object.keys(CATALOG_COPY)).toHaveLength(22);
      expect(Object.keys(COMMON_COPY)).toHaveLength(2);
    });

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of [...Object.entries(CATALOG_COPY), ...Object.entries(COMMON_COPY)]) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps the coinDetail keys in the catalog files and the ui.coin keys in the common files', () => {
      for (const [key, text] of Object.entries(CATALOG_COPY)) {
        expect((enCatalog as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCatalog as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
      for (const [key, text] of Object.entries(COMMON_COPY)) {
        expect((enCommon as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCommon as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of [...Object.keys(CATALOG_COPY), ...Object.keys(COMMON_COPY)]) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['coinDetail.obverseAlt'])).toEqual(['{coin}']);
      expect(placeholders(en['coinDetail.lightboxCounter'])).toEqual(['{n}', '{total}']);
      expect(placeholders(en['coinDetail.showObverse'])).toEqual([]);
      expect(placeholders(en['ui.coin.showReverseOf'])).toEqual(['{coin}']);
    });

    it('translates every new key into Spanish text that differs from the English', () => {
      for (const key of [...Object.keys(CATALOG_COPY), ...Object.keys(COMMON_COPY)]) {
        if (key === 'coinDetail.lightboxCounter') continue;
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('removes coinDetail.placeholderCaption from both locales and both catalog files', () => {
      expect(en['coinDetail.placeholderCaption']).toBeUndefined();
      expect(es['coinDetail.placeholderCaption']).toBeUndefined();
      expect(Object.keys(enCatalog)).not.toContain('coinDetail.placeholderCaption');
      expect(Object.keys(esCatalog)).not.toContain('coinDetail.placeholderCaption');
    });

    it('keeps the reused attribution keys', () => {
      expect(en['coinDetail.imageAttributionPrefix']).toBe('Image:');
      expect(en['coinDetail.unknownSource']).toBe('Unknown source');
      expect(es['coinDetail.imageAttributionPrefix']).toBeDefined();
    });
  });
});
