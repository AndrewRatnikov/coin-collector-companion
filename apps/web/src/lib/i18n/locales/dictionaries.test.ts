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
 *                   runs/run_20261211_063437/plan.md § Interface Contract → i18n keys (the brief's Copy table)
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Copy (the brief's two tables)
 *                   runs/run_20261215_071823/plan.md § Approach › i18n and § Interface Contract → i18n
 *                   runs/run_20261219_180632/plan.md § Interface Contract → Copy
 *                   runs/run_20261223_071218/plan.md § Approach §11 Copy
 * Covers criteria: #1, #2, #5 (from prd.md), plus #6, #7 of run_20261110_062926
 *                  and #3, #19 of run_20261117_063301, and #15 of run_20261120_215525,
 *                  and #14 of run_20261120_225014, and #7 of run_20261123_220432,
 *                  and #15 of run_20261129_232630, and #27 of run_20261130_224602,
 *                  and #23, #24 of run_20261202_211025,
 *                  and #18 of run_20261203_215929,
 *                  and #30 of run_20261211_063437,
 *                  and #6, #24 of run_20261212_220243,
 *                  and #22 of run_20261215_071823,
 *                  and #3, #22 of run_20261219_180632,
 *                  and #29 of run_20261223_071218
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
 * run_20261211_063437: a new block at the end pins the import.* and admin.* copy of the "import own coins"
 * brief (including the two changed strings) and asserts import.result.created and import.result.skipped
 * are gone. Existing assertions are untouched.
 *
 * run_20261212_220243: the privacy.storedBody assertion of the Google block changes (its last part now names the
 * copies, prices and private notes: an expected change, not a regression); a new block at the end pins the new
 * coinDetail.*, ui.*, collection.* and import.* copy (exact English and Spanish text), the changed
 * import.limitsHint / import.error.fileTooLarge, and the three removed keys.
 *
 * run_20261215_071823: the new `reports` area joins AREA_PREFIXES, EN_AREAS and ES_AREAS (prefixes report, myReports,
 * adminReports). The privacy.storedBody assertions of the Google block and of the run_20261212_220243 block change
 * (an expected change: the text now ends with the data-report sentence before "Nothing else."), and a new block at
 * the end pins the whole reports copy, the changed admin.submissionsTitle, settings.deleteAccountWhatIsDeleted and
 * privacy.analyticsBody. Every other assertion is unchanged.
 *
 * run_20261219_180632: the new `stats` area (prefix stats) joins AREA_PREFIXES, EN_AREAS and ES_AREAS, and a new block
 * pins its copy, placeholder parity and area placement. The assertion that pins the bracketed analytics list of
 * privacy.analyticsBody (the last test of the run_20261215_071823 block) changes to the new text: an expected
 * change, not a regression. Every other assertion is unchanged.
 *
 * run_20261223_071218: the new `quick-add` area (prefix quickAdd) joins AREA_PREFIXES, EN_AREAS and ES_AREAS, and a
 * new block at the end pins its copy and the two new setPage.* toast keys. Existing assertions are untouched.
 *
 * run_20270101_192626: the bracketed analytics list pinned by the run_20261219_180632 block also names printing a
 * checklist or a collector's set (an expected change).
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
import enQuickAdd from '@/lib/i18n/locales/en/quick-add';
import enReports from '@/lib/i18n/locales/en/reports';
import enSetNew from '@/lib/i18n/locales/en/set-new';
import enSets from '@/lib/i18n/locales/en/sets';
import enStats from '@/lib/i18n/locales/en/stats';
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
import esQuickAdd from '@/lib/i18n/locales/es/quick-add';
import esReports from '@/lib/i18n/locales/es/reports';
import esSetNew from '@/lib/i18n/locales/es/set-new';
import esSets from '@/lib/i18n/locales/es/sets';
import esStats from '@/lib/i18n/locales/es/stats';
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
  reports: ['report', 'myReports', 'adminReports'],
  stats: ['stats'],
  'quick-add': ['quickAdd'],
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
  reports: enReports,
  stats: enStats,
  'quick-add': enQuickAdd,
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
  reports: esReports,
  stats: esStats,
  'quick-add': esQuickAdd,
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
      expect(en['nav.canonicalSets']).toBe('Checklists');
      expect(en['nav.publicSets']).toBe("Collectors' sets");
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
      // run_20261225_144813: saved want lists.
      'wantList.savedOffline',
      'wantList.savedNotRefreshed',
      'wantList.notSaved',
      'wantList.savedListsTitle',
      'wantList.savedListsIntro',
      'wantList.savedListsEmpty',
      'wantList.savedOn',
      // run_20261226_165951: marking coins as owned.
      'wantList.markCoins',
      'wantList.markDone',
      'wantList.markCoinLabel',
      'wantList.markedToast',
      'wantList.markFailed',
      'wantList.waitingOne',
      'wantList.waitingOther',
      'wantList.droppedTitle',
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
      // run_20261225_144813
      'privacy.savedListsBody',
      // run_20261226_165951
      'privacy.markedCoinsBody',
      // run_20270101_222806
      'privacy.sharedSetsBody',
    ];

    it('has exactly the thirteen contract keys in both privacy files', () => {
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
      'canonicalSets.countOne': { en: '1 checklist', es: '1 lista' },
      'canonicalSets.countMany': { en: '{n} checklists', es: '{n} listas' },
      'canonicalSets.searchLabel': { en: 'Search checklists', es: 'Buscar listas' },
      'canonicalSets.searchPlaceholder': {
        en: 'Search checklists, e.g. Morgan',
        es: 'Buscar listas, p. ej. Morgan',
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
        es: 'Ninguna lista coincide con “{query}”',
      },
      'canonicalSets.noMatchBody': {
        en: 'Try fewer words, or look in all {n} checklists.',
        es: 'Prueba con menos palabras o busca entre las {n} listas.',
      },
      'canonicalSets.noMatchClear': { en: 'Clear search and filter', es: 'Borrar búsqueda y filtro' },
      'canonicalSets.noGroupTitle': {
        en: 'No checklists of this size',
        es: 'No hay listas de este tamaño',
      },
      'canonicalSets.noGroupShowAll': { en: 'Show all checklists', es: 'Ver todas las listas' },
      'publicSets.countOne': { en: '1 set', es: '1 colección' },
      'publicSets.countMany': { en: '{n} sets', es: '{n} colecciones' },
      'publicSets.searchLabel': { en: "Search collectors' sets", es: 'Buscar colecciones de coleccionistas' },
      'publicSets.searchPlaceholder': {
        en: "Search collectors' sets by name",
        es: 'Buscar colecciones de coleccionistas por nombre',
      },
      'publicSets.filterGroupLabel': { en: 'Filter by origin', es: 'Filtrar por origen' },
      'publicSets.filterAll': { en: 'All', es: 'Todas' },
      'publicSets.filterChecklist': { en: 'Based on a checklist', es: 'Basadas en una lista' },
      'publicSets.filterCollector': {
        en: 'Copied from a collector’s set',
        es: 'Copiadas de la colección de un coleccionista',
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
        en: "Try fewer words, or look in all {n} collectors' sets.",
        es: 'Prueba con menos palabras o busca entre las {n} colecciones de coleccionistas.',
      },
      'publicSets.noMatchClear': { en: 'Clear search and filter', es: 'Borrar búsqueda y filtro' },
      'publicSets.noGroupTitle': {
        en: "No collectors' sets in this group",
        es: 'No hay colecciones de coleccionistas en este grupo',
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
        'Your account email, a hash of your password if you set one, your Google account id if you sign in with Google, the sets you build, and the coins you mark as owned with their grades, and the copies, prices and private notes you save for them. If you report a data issue on a coin, we keep the report (its category, your note, any link and suggested value) with your account; only you and the catalog editors see it, and it is deleted with your account. Nothing else.',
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

  describe('run_20261211_063437 criterion 30: import own coins copy', () => {
    const IMPORT_COPY: Record<string, { en: string; es: string }> = {
      'import.step.label': { en: 'Import steps', es: 'Pasos de la importación' },
      'import.step.matches': { en: 'Review', es: 'Revisar' },
      'import.step.ownCoins': { en: 'Add your own coins', es: 'Añadir tus propias monedas' },
      'import.step.done': { en: 'Done', es: 'Listo' },
      'import.step.counter': { en: 'Step {n} of {total}', es: 'Paso {n} de {total}' },
      'import.summary.unmatched': { en: 'Not in the catalog', es: 'No están en el catálogo' },
      'import.status.unmatched': { en: 'Not in catalog', es: 'No está en el catálogo' },
      'import.row.addInStep2': { en: 'Add it in step 2', es: 'Añádela en el paso 2' },
      'import.flag.ownSubmission': { en: 'Your submission, waiting for review', es: 'Tu envío, pendiente de revisión' },
      'import.bar.readyOne': { en: '1 coin ready to import', es: '1 moneda lista para importar' },
      'import.bar.readyOther': { en: '{count} coins ready to import', es: '{count} monedas listas para importar' },
      'import.bar.notInCatalogOne': { en: '· 1 row not in the catalog', es: '· 1 fila no está en el catálogo' },
      'import.bar.notInCatalogOther': {
        en: '· {count} rows not in the catalog',
        es: '· {count} filas no están en el catálogo',
      },
      'import.bar.nothing': { en: 'Nothing to import', es: 'No hay nada que importar' },
      'import.next': { en: 'Next: add your own coins', es: 'Siguiente: añadir tus propias monedas' },
      'import.back': { en: 'Back', es: 'Atrás' },
      'import.confirming': { en: 'Importing…', es: 'Importando…' },
      'import.own.titleOne': { en: "1 row isn't in the catalog", es: '1 fila no está en el catálogo' },
      'import.own.titleOther': {
        en: "{count} rows aren't in the catalog",
        es: '{count} filas no están en el catálogo',
      },
      'import.own.intro': {
        en: "Add them as your own coins: owned at once, private to you until a reviewer adds them to the catalog. Set each group's country and denomination; open a group to change a row.",
        es: 'Añádelas como tus propias monedas: pasan a tu colección al momento y solo tú las ves hasta que un revisor las añada al catálogo. Indica el país y la denominación de cada grupo; abre un grupo para cambiar una fila.',
      },
      'import.own.fromStep1One': {
        en: 'From step 1: 1 matched coin will be added.',
        es: 'Del paso 1: se añadirá 1 moneda coincidente.',
      },
      'import.own.fromStep1Other': {
        en: 'From step 1: {count} matched coins will be added.',
        es: 'Del paso 1: se añadirán {count} monedas coincidentes.',
      },
      'import.own.ownPendingOne': {
        en: '1 of them is your submission, waiting for review.',
        es: '1 es un envío tuyo, pendiente de revisión.',
      },
      'import.own.ownPendingOther': {
        en: '{count} of them are your submissions, waiting for review.',
        es: '{count} son envíos tuyos, pendientes de revisión.',
      },
      'import.own.columnGroup': { en: 'In your file', es: 'En tu archivo' },
      'import.own.columnSelected': { en: 'Selected', es: 'Seleccionadas' },
      'import.own.selectAllReady': { en: 'Every ready group', es: 'Todos los grupos listos' },
      'import.own.groupCountOne': { en: '1 group', es: '1 grupo' },
      'import.own.groupCountOther': { en: '{count} groups', es: '{count} grupos' },
      'import.own.selectGroupOne': { en: 'Select {group}, 1 row', es: 'Seleccionar {group}, 1 fila' },
      'import.own.selectGroupOther': { en: 'Select {group}, {count} rows', es: 'Seleccionar {group}, {count} filas' },
      'import.own.groupSelected': {
        en: '{selected} of {total} selected',
        es: '{selected} de {total} seleccionadas',
      },
      'import.own.showRows': { en: 'Show rows of {group}', es: 'Mostrar filas de {group}' },
      'import.own.hideRows': { en: 'Hide rows of {group}', es: 'Ocultar filas de {group}' },
      'import.own.showMoreRowsOne': { en: 'Show 1 more row', es: 'Mostrar 1 fila más' },
      'import.own.showMoreRowsOther': { en: 'Show {count} more rows', es: 'Mostrar {count} filas más' },
      'import.own.showMoreGroupsOne': { en: 'Show 1 more group', es: 'Mostrar 1 grupo más' },
      'import.own.showMoreGroupsOther': { en: 'Show {count} more groups', es: 'Mostrar {count} grupos más' },
      'import.own.needsCountry': { en: 'Choose a country', es: 'Elige un país' },
      'import.own.needsDenomination': { en: 'Choose a denomination', es: 'Elige una denominación' },
      'import.own.needsBoth': { en: 'Choose a country and denomination', es: 'Elige un país y una denominación' },
      'import.own.rowsNeedFixOne': { en: '1 row needs a fix', es: '1 fila necesita una corrección' },
      'import.own.rowsNeedFixOther': { en: '{count} rows need a fix', es: '{count} filas necesitan una corrección' },
      'import.own.limitReached': { en: 'limit reached', es: 'límite alcanzado' },
      'import.own.line': { en: 'Line {line}', es: 'Línea {line}' },
      'import.own.selectRow': { en: 'Select line {line}', es: 'Seleccionar línea {line}' },
      'import.own.yearLabel': { en: 'Year, line {line}', es: 'Año, línea {line}' },
      'import.own.mintMarkLabel': { en: 'Mint mark, line {line}', es: 'Marca de ceca, línea {line}' },
      'import.own.varietyLabel': { en: 'Variety, line {line}', es: 'Variedad, línea {line}' },
      'import.own.mintPlaceholder': { en: 'Mint', es: 'Ceca' },
      'import.own.countryLabel': { en: 'Country, {group}', es: 'País, {group}' },
      'import.own.denominationLabel': { en: 'Denomination, {group}', es: 'Denominación, {group}' },
      'import.own.yearRange': {
        en: 'Line {line}: year must be between 1000 and {max}.',
        es: 'Línea {line}: el año debe estar entre 1000 y {max}.',
      },
      'import.own.yearRequired': { en: 'Line {line}: enter a year.', es: 'Línea {line}: escribe un año.' },
      'import.combo.placeholder': { en: 'Choose or type…', es: 'Elige o escribe…' },
      'import.combo.inCatalog': { en: 'In the catalog', es: 'En el catálogo' },
      'import.combo.newInImport': { en: 'New in this import', es: 'Nuevos en esta importación' },
      'import.combo.addCountry': { en: 'Add "{value}" as a new country', es: 'Añadir «{value}» como país nuevo' },
      'import.combo.addDenomination': {
        en: 'Add "{value}" as a new denomination',
        es: 'Añadir «{value}» como denominación nueva',
      },
      'import.combo.newTag': { en: 'New', es: 'Nuevo' },
      'import.combo.loading': { en: 'Loading catalog values…', es: 'Cargando valores del catálogo…' },
      'import.combo.error': {
        en: "Couldn't load catalog values. You can still type a new one.",
        es: 'No se pudieron cargar los valores del catálogo. Aún puedes escribir uno nuevo.',
      },
      'import.combo.noMatch': { en: 'No catalog value matches', es: 'Ningún valor del catálogo coincide' },
      'import.count.desktop': {
        en: '{count} of {max} selected as your coins',
        es: '{count} de {max} seleccionadas como tus monedas',
      },
      'import.count.desktopMatched': {
        en: '· {count} matched coins from step 1',
        es: '· {count} monedas coincidentes del paso 1',
      },
      'import.count.phone': { en: '{count} of {max} selected', es: '{count} de {max} seleccionadas' },
      'import.count.phoneMatched': { en: '· plus {count} matched', es: '· más {count} coincidentes' },
      'import.count.atCap': { en: '· the most for one import', es: '· el máximo por importación' },
      'import.cap.notice': {
        en: '{max} selected, the most for one import. Confirm these, then import the same file again for the rest. Rows you add now will show as your submissions.',
        es: '{max} seleccionadas, el máximo por importación. Confirma estas y vuelve a importar el mismo archivo para el resto. Las filas que añadas ahora aparecerán como envíos tuyos.',
      },
      'import.error.tooManyPending': {
        en: 'You can have at most {max} coins waiting for review. Select fewer rows, or import again after some are reviewed.',
        es: 'Puedes tener como máximo {max} monedas pendientes de revisión. Selecciona menos filas o vuelve a importar cuando se hayan revisado algunas.',
      },
      'import.error.nothingImported': { en: 'Nothing was imported.', es: 'No se importó nada.' },
      'import.noneUnmatched': {
        en: 'No row is missing from the catalog, so there is nothing to add as your own coins.',
        es: 'Ninguna fila falta en el catálogo, así que no hay nada que añadir como tus propias monedas.',
      },
      'import.allOwned.titleOne': {
        en: 'The only row is already in your collection',
        es: 'La única fila ya está en tu colección',
      },
      'import.allOwned.titleOther': {
        en: 'All {count} rows are already in your collection',
        es: 'Las {count} filas ya están en tu colección',
      },
      'import.allOwned.body': { en: 'Nothing to import.', es: 'No hay nada que importar.' },
      'import.allOwned.invalidOne': { en: "1 row can't be imported", es: '1 fila no se puede importar' },
      'import.allOwned.invalidOther': {
        en: "{count} rows can't be imported",
        es: '{count} filas no se pueden importar',
      },
      'import.download.link': {
        en: 'Download rows not imported (CSV)',
        es: 'Descargar filas no importadas (CSV)',
      },
      'import.download.button': { en: 'Download rows not imported', es: 'Descargar filas no importadas' },
      'import.download.reasonHeader': { en: 'Reason', es: 'Motivo' },
      'import.download.notSelected': { en: 'Not selected', es: 'No seleccionada' },
      'import.download.alreadySubmitted': {
        en: 'Already submitted by someone else',
        es: 'Otra persona ya la envió',
      },
      'import.result.imported': { en: 'Imported', es: 'Importadas' },
      'import.result.importedHint': {
        en: 'Catalog coins added to your collection',
        es: 'Monedas del catálogo añadidas a tu colección',
      },
      'import.result.submitted': { en: 'Added as your coins', es: 'Añadidas como tus monedas' },
      'import.result.submittedHint': {
        en: 'Owned now, waiting for review',
        es: 'Ya en tu colección, pendientes de revisión',
      },
      'import.result.alreadyOwnedHint': { en: 'Nothing changed', es: 'Sin cambios' },
      'import.result.skippedOthers': { en: 'Skipped', es: 'Omitidas' },
      'import.result.skippedOthersHint': {
        en: 'Already submitted by someone else',
        es: 'Otra persona ya las envió',
      },
      'import.result.skippedTextOne': {
        en: '1 row was already submitted by someone else and is waiting for review. Once it is in the catalog, import the file again to add it.',
        es: 'Otra persona ya envió 1 fila y está pendiente de revisión. Cuando esté en el catálogo, vuelve a importar el archivo para añadirla.',
      },
      'import.result.skippedTextOther': {
        en: '{count} rows were already submitted by someone else and are waiting for review. Once they are in the catalog, import the file again to add them.',
        es: 'Otra persona ya envió {count} filas y están pendientes de revisión. Cuando estén en el catálogo, vuelve a importar el archivo para añadirlas.',
      },
      'import.result.notImportedOne': { en: '1 row was not imported', es: '1 fila no se importó' },
      'import.result.notImportedOther': { en: '{count} rows were not imported', es: '{count} filas no se importaron' },
      'import.result.notImportedHint': {
        en: 'Not selected, invalid, ambiguous or skipped. The file has your original columns plus a Reason column.',
        es: 'No seleccionadas, no válidas, ambiguas u omitidas. El archivo tiene tus columnas originales más una columna Motivo.',
      },
    };

    const ADMIN_COPY: Record<string, { en: string; es: string }> = {
      'admin.source': { en: 'Source', es: 'Origen' },
      'admin.sourceForm': { en: 'Form', es: 'Formulario' },
      'admin.sourceImport': { en: 'Import', es: 'Importación' },
      'admin.sourceAll': { en: 'All', es: 'Todos' },
      'admin.importGroupsTitle': { en: 'Import groups', es: 'Grupos de importación' },
      'admin.importGroupsIntro': {
        en: 'Pending import coins by country and denomination. Approve all adds every coin in the group to the public catalog; their owners keep them.',
        es: 'Monedas pendientes de importaciones, por país y denominación. Aprobar todo añade todas las monedas del grupo al catálogo público; sus dueños las conservan.',
      },
      'admin.importGroupsColumnGroup': { en: 'Country · Denomination', es: 'País · Denominación' },
      'admin.importGroupsColumnCount': { en: 'Pending coins', es: 'Monedas pendientes' },
      'admin.importGroupsEmpty': {
        en: 'No import submissions are waiting for review.',
        es: 'No hay envíos de importaciones pendientes de revisión.',
      },
      'admin.showGroup': { en: 'Show', es: 'Mostrar' },
      'admin.showingBelow': { en: 'Showing below', es: 'Se muestran abajo' },
      'admin.groupPendingOne': { en: '{group} · 1 pending', es: '{group} · 1 pendiente' },
      'admin.groupPendingOther': { en: '{group} · {count} pending', es: '{group} · {count} pendientes' },
      'admin.approveAll': { en: 'Approve all', es: 'Aprobar todo' },
      'admin.approveGroupTitleOne': { en: 'Approve 1 coin?', es: '¿Aprobar 1 moneda?' },
      'admin.approveGroupTitleOther': { en: 'Approve {count} coins?', es: '¿Aprobar {count} monedas?' },
      'admin.approveGroupBody': {
        en: 'Every pending {group} coin from an import becomes public in the catalog. The collectors who own them keep them.',
        es: 'Todas las monedas pendientes de {group} que vienen de importaciones pasan a ser públicas en el catálogo. Los coleccionistas que las tienen las conservan.',
      },
      'admin.approveGroupConfirmOne': { en: 'Approve 1 coin', es: 'Aprobar 1 moneda' },
      'admin.approveGroupConfirmOther': { en: 'Approve {count} coins', es: 'Aprobar {count} monedas' },
      'admin.approvedOne': { en: 'Approved 1 coin.', es: 'Se aprobó 1 moneda.' },
      'admin.approvedOther': { en: 'Approved {count} coins.', es: 'Se aprobaron {count} monedas.' },
      'admin.showMoreGroupsOne': { en: 'Show 1 more group', es: 'Mostrar 1 grupo más' },
      'admin.showMoreGroupsOther': { en: 'Show {count} more groups', es: 'Mostrar {count} grupos más' },
      'admin.fromImport': { en: 'From import', es: 'De importación' },
    };

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of [...Object.entries(IMPORT_COPY), ...Object.entries(ADMIN_COPY)]) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps the import keys in the collection files and the admin keys in the catalog files', () => {
      for (const [key, text] of Object.entries(IMPORT_COPY)) {
        expect((enCollection as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCollection as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
      for (const [key, text] of Object.entries(ADMIN_COPY)) {
        expect((enCatalog as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCatalog as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of [...Object.keys(IMPORT_COPY), ...Object.keys(ADMIN_COPY)]) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
    });

    it('removes import.result.created and import.result.skipped from both locales', () => {
      for (const key of ['import.result.created', 'import.result.skipped']) {
        expect(en[key], `en ${key}`).toBeUndefined();
        expect(es[key], `es ${key}`).toBeUndefined();
      }
    });
  });

  describe('run_20261212_220243 criterion 24: copies, price and note copy', () => {
    const CATALOG_COPY: Record<string, { en: string; es: string }> = {
      'coinDetail.detailsTitle': { en: 'Your coin', es: 'Tu moneda' },
      'coinDetail.detailsSheetTitle': { en: 'Your {title}', es: 'Tu {title}' },
      'coinDetail.detailsEdit': { en: 'Edit details', es: 'Editar detalles' },
      'coinDetail.detailsAdd': { en: 'Add details', es: 'Añadir detalles' },
      'coinDetail.detailsEmpty': {
        en: 'Keep the grade, how many copies you have, what you paid and a private note here.',
        es: 'Guarda aquí la conservación, cuántos ejemplares tienes, lo que pagaste y una nota privada.',
      },
      'coinDetail.ownedSince': { en: 'Owned since {date}', es: 'La tienes desde el {date}' },
      'coinDetail.gradeBestCopy': { en: 'Grade, best copy', es: 'Conservación, mejor ejemplar' },
      'coinDetail.copies': { en: 'Copies', es: 'Ejemplares' },
      'coinDetail.copiesFewer': { en: 'One copy fewer', es: 'Un ejemplar menos' },
      'coinDetail.copiesMore': { en: 'One copy more', es: 'Un ejemplar más' },
      'coinDetail.totalPaid': { en: 'Total paid', es: 'Total pagado' },
      'coinDetail.totalPaidAll': { en: 'Total paid, all copies', es: 'Total pagado, todos los ejemplares' },
      'coinDetail.currency': { en: 'Currency', es: 'Divisa' },
      'coinDetail.note': { en: 'Private note', es: 'Nota privada' },
      'coinDetail.notePrivate': { en: 'Only you can see this.', es: 'Solo tú puedes verla.' },
      'coinDetail.noteCounter': { en: '{n} / {max}', es: '{n} / {max}' },
      'coinDetail.valueNotSet': { en: 'Not set', es: 'Sin indicar' },
      'coinDetail.detailsSave': { en: 'Save', es: 'Guardar' },
      'coinDetail.errorCopies': { en: 'Enter a number from 1 to 9,999.', es: 'Escribe un número del 1 al 9999.' },
      'coinDetail.errorPrice': {
        en: 'Enter an amount with at most 2 decimals, for example 1,450.00.',
        es: 'Escribe un importe con 2 decimales como máximo, por ejemplo 1450,00.',
      },
      'coinDetail.errorPriceMax': {
        en: 'Enter an amount under 100,000,000.',
        es: 'Escribe un importe menor que 100.000.000.',
      },
      'coinDetail.errorNote': {
        en: 'The note is too long. Shorten it to 1,000 characters.',
        es: 'La nota es demasiado larga. Acórtala a 1000 caracteres.',
      },
      'coinDetail.detailsFailed': {
        en: 'Couldn’t save. Your changes are still here. Check your connection and try again.',
        es: 'No se pudo guardar. Tus cambios siguen aquí. Revisa tu conexión e inténtalo de nuevo.',
      },
      'coinDetail.discardTitle': { en: 'Discard your changes?', es: '¿Descartar los cambios?' },
      'coinDetail.discardConfirm': { en: 'Discard', es: 'Descartar' },
      'coinDetail.discardKeep': { en: 'Keep editing', es: 'Seguir editando' },
      'coinDetail.liveDetailsSaved': { en: 'Details saved for {title}.', es: 'Detalles guardados para {title}.' },
    };

    const COMMON_COPY: Record<string, { en: string; es: string }> = {
      'ui.removeDetails.title': { en: 'Remove {title}?', es: '¿Quitar {title}?' },
      'ui.removeDetails.body': {
        en: 'The copies, price and note you saved for this coin are deleted too.',
        es: 'También se borran los ejemplares, el precio y la nota que guardaste para esta moneda.',
      },
      'ui.removeDetails.confirm': { en: 'Remove', es: 'Quitar' },
      'ui.removeDetails.bulkTitle': { en: 'Mark {n} coins as missing?', es: '¿Marcar {n} monedas como faltantes?' },
      'ui.removeDetails.bulkTitleOne': { en: 'Mark 1 coin as missing?', es: '¿Marcar 1 moneda como faltante?' },
      'ui.removeDetails.bulkBody': {
        en: 'Coins with saved copies, a price or a note: {n}. Those details are deleted too.',
        es: 'Monedas con ejemplares, precio o nota guardados: {n}. Esos detalles también se borran.',
      },
      'ui.removeDetails.bulkConfirm': { en: 'Mark missing', es: 'Marcar faltantes' },
      'ui.coin.copies': { en: '{n} copies', es: '{n} ejemplares' },
      'ui.coin.hasNote': { en: 'Has a note', es: 'Tiene una nota' },
    };

    const COLLECTION_COPY: Record<string, { en: string; es: string }> = {
      'collection.spares': { en: 'Spares', es: 'Repetidas' },
      'collection.totalsCopies': { en: '{n} copies', es: '{n} ejemplares' },
      'collection.totalsPaid': { en: '{amounts} paid', es: '{amounts} pagados' },
      'import.field.copies': { en: 'Copies (optional)', es: 'Ejemplares (opcional)' },
      'import.field.totalPaid': { en: 'Total paid (optional)', es: 'Total pagado (opcional)' },
      'import.field.currency': { en: 'Currency (optional)', es: 'Divisa (opcional)' },
      'import.field.note': { en: 'Private note (optional)', es: 'Nota privada (opcional)' },
      'import.defaultCurrency': { en: 'Prices with no currency are in', es: 'Los precios sin divisa están en' },
      'import.summary.details': { en: 'Details to set', es: 'Detalles a guardar' },
      'import.willChangeOne': {
        en: '1 coin you already own will change: its details are replaced by the ones in the file. Blank cells change nothing.',
        es: '1 moneda que ya tienes cambiará: sus detalles se sustituyen por los del archivo. Las celdas vacías no cambian nada.',
      },
      'import.willChangeOther': {
        en: '{count} coins you already own will change: their details are replaced by the ones in the file. Blank cells change nothing.',
        es: '{count} monedas que ya tienes cambiarán: sus detalles se sustituyen por los del archivo. Las celdas vacías no cambian nada.',
      },
      'import.flag.willChange': { en: 'Will change', es: 'Cambiará' },
      'import.detailWarnings.title': { en: 'Details not recognised', es: 'Detalles no reconocidos' },
      'import.detailWarnings.intro': {
        en: 'These coins are imported without the value shown.',
        es: 'Estas monedas se importan sin el valor indicado.',
      },
      'import.warning.copies_not_recognised': { en: 'Copies not recognised', es: 'Ejemplares no reconocidos' },
      'import.warning.price_not_recognised': { en: 'Price not recognised', es: 'Precio no reconocido' },
      'import.warning.currency_not_recognised': { en: 'Currency not recognised', es: 'Divisa no reconocida' },
      'import.warning.note_too_long': {
        en: 'Note longer than 1,000 characters',
        es: 'Nota de más de 1000 caracteres',
      },
      'import.result.updatedHint': { en: '{count} updated from the file', es: '{count} actualizadas con el archivo' },
      'import.limitsHint': { en: 'CSV only, up to 5 MB and 2,000 rows.', es: 'Solo CSV, hasta 5 MB y 2.000 filas.' },
      'import.error.fileTooLarge': { en: 'The file is larger than 5 MB.', es: 'El archivo supera 5 MB.' },
    };

    const ALL_COPY = { ...CATALOG_COPY, ...COMMON_COPY, ...COLLECTION_COPY };

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(ALL_COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps coinDetail.* in the catalog files, ui.* in the common files, collection.* and import.* in the collection files', () => {
      for (const [key, text] of Object.entries(CATALOG_COPY)) {
        expect((enCatalog as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCatalog as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
      for (const [key, text] of Object.entries(COMMON_COPY)) {
        expect((enCommon as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCommon as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
      for (const [key, text] of Object.entries(COLLECTION_COPY)) {
        expect((enCollection as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esCollection as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of Object.keys(ALL_COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['coinDetail.noteCounter'])).toEqual(['{max}', '{n}']);
      expect(placeholders(en['collection.totalsPaid'])).toEqual(['{amounts}']);
      expect(placeholders(en['import.willChangeOne'])).toEqual([]);
      expect(placeholders(en['import.willChangeOther'])).toEqual(['{count}']);
    });

    it('translates the copy into Spanish text that differs from the English, except the counter', () => {
      for (const key of Object.keys(ALL_COPY)) {
        if (key === 'coinDetail.noteCounter') continue;
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('removes grade.saveFailed, coinDetail.liveGradeSaved and coinDetail.liveGradeFailed', () => {
      for (const key of ['grade.saveFailed', 'coinDetail.liveGradeSaved', 'coinDetail.liveGradeFailed']) {
        expect(en[key], `en ${key}`).toBeUndefined();
        expect(es[key], `es ${key}`).toBeUndefined();
      }
    });

    it('reuses the existing keys the brief names, with their current copy', () => {
      expect(en['grade.label']).toBe('Grade');
      expect(en['grade.notSet']).toBe('Not set');
      expect(en['common.cancel']).toBeDefined();
      expect(en['common.close']).toBeDefined();
      expect(en['coinDetail.saving']).toBeDefined();
      expect(en['coinDetail.tryAgain']).toBeDefined();
    });

    it('ends privacy.storedBody with the data-report sentence and then "Nothing else." in both languages, and keeps its beginning', () => {
      expect(en['privacy.storedBody']).toContain(
        'the coins you mark as owned with their grades, and the copies, prices and private notes you save for them.',
      );
      expect(en['privacy.storedBody']).toContain(
        'and it is deleted with your account. Nothing else.',
      );
      expect(es['privacy.storedBody']).toContain(
        'y los ejemplares, precios y notas privadas que guardas para ellas.',
      );
      expect(es['privacy.storedBody']).toContain('y se borra con tu cuenta. Nada más.');
      expect(en['privacy.storedBody'].startsWith('Your account email, a hash of your password if you set one')).toBe(true);
    });
  });

  describe('run_20261215_071823 criterion 22: data reports copy, changed strings and the new area', () => {
    const REPORTS_COPY: Record<string, { en: string; es: string }> = {
      'report.link': { en: 'Report a data issue', es: 'Informar de un error en los datos' },
      'report.photoLink': { en: 'Report a photo issue', es: 'Informar de un error en la foto' },
      'report.title': { en: 'Report a data issue', es: 'Informar de un error en los datos' },
      'report.question': { en: 'What looks wrong?', es: '¿Qué parece incorrecto?' },
      'report.category.photo': { en: 'Wrong photo or wrong side', es: 'Foto equivocada o cara equivocada' },
      'report.category.photo_licence': { en: 'Photo licence or attribution', es: 'Licencia o atribución de la foto' },
      'report.category.mintage': { en: 'Mintage', es: 'Tirada' },
      'report.category.key_date': { en: 'Key-date flag', es: 'Marca de fecha clave' },
      'report.category.year': { en: 'Year', es: 'Año' },
      'report.category.mint_mark': { en: 'Mint mark or variety', es: 'Marca de ceca o variedad' },
      'report.category.specs': { en: 'Specs', es: 'Especificaciones' },
      'report.category.specsLong': {
        en: 'Specs (diameter, weight, thickness, material)',
        es: 'Especificaciones (diámetro, peso, grosor, material)',
      },
      'report.category.duplicate': { en: 'Duplicate of another coin', es: 'Duplicado de otra moneda' },
      'report.category.other': { en: 'Something else', es: 'Otra cosa' },
      'report.now': { en: 'now {value}', es: 'ahora {value}' },
      'report.notRecorded': { en: 'not recorded', es: 'sin registrar' },
      'report.none': { en: 'none', es: 'ninguna' },
      'report.yes': { en: 'Yes', es: 'Sí' },
      'report.no': { en: 'No', es: 'No' },
      'report.alreadyReported': { en: '(already reported)', es: '(ya informado)' },
      'report.field.mintage': { en: 'Correct mintage (optional)', es: 'Tirada correcta (opcional)' },
      'report.field.year': { en: 'Correct year (optional)', es: 'Año correcto (opcional)' },
      'report.field.keyDate': { en: 'Should it be a key date? (optional)', es: '¿Debería ser fecha clave? (opcional)' },
      'report.field.mintMark': {
        en: 'Correct mint mark or variety (optional)',
        es: 'Marca de ceca o variedad correcta (opcional)',
      },
      'report.field.specs': { en: 'Correct values (optional)', es: 'Valores correctos (opcional)' },
      'report.field.specsPlaceholder': { en: 'for example 19.00 mm, 3.11 g', es: 'por ejemplo 19,00 mm, 3,11 g' },
      'report.field.duplicate': { en: 'Link to the other coin (optional)', es: 'Enlace a la otra moneda (opcional)' },
      'report.source': { en: 'Source link (optional)', es: 'Enlace a la fuente (opcional)' },
      'report.note': { en: 'Anything else we should know? (optional)', es: '¿Algo más que debamos saber? (opcional)' },
      'report.counter': { en: '{n} / {max}', es: '{n} / {max}' },
      'report.private': {
        en: 'Only you and the catalog editors see this.',
        es: 'Solo tú y los editores del catálogo veis esto.',
      },
      'report.notInstant': {
        en: "A report doesn't change the coin straight away: an editor checks it first.",
        es: 'Un informe no cambia la moneda al momento: primero lo revisa un editor.',
      },
      'report.send': { en: 'Send report', es: 'Enviar informe' },
      'report.sending': { en: 'Sending…', es: 'Enviando…' },
      'report.tryAgain': { en: 'Try again', es: 'Intentar de nuevo' },
      'report.errorCategory': { en: 'Choose what looks wrong.', es: 'Elige qué parece incorrecto.' },
      'report.errorMintage': {
        en: 'Enter a whole number, for example 484,000.',
        es: 'Escribe un número entero, por ejemplo 484.000.',
      },
      'report.errorYear': { en: 'Enter a year from 1700 to {max}.', es: 'Escribe un año entre 1700 y {max}.' },
      'report.errorTextTooLong': { en: 'Shorten this to {max} characters.', es: 'Acórtalo a {max} caracteres.' },
      'report.errorLink': {
        en: 'Enter a full link starting with https:// or http://.',
        es: 'Escribe un enlace completo que empiece por https:// o http://.',
      },
      'report.errorNoteRequired': { en: "Tell us what's wrong.", es: 'Cuéntanos qué está mal.' },
      'report.errorNoteTooLong': {
        en: 'The text is too long. Shorten it to 1,000 characters.',
        es: 'El texto es demasiado largo. Acórtalo a 1000 caracteres.',
      },
      'report.failed': {
        en: "Couldn't send your report. Everything you wrote is still here. Check your connection and try again.",
        es: 'No se pudo enviar tu informe. Todo lo que escribiste sigue aquí. Revisa tu conexión e inténtalo de nuevo.',
      },
      'report.limited': {
        en: 'Too many reports from this connection in the last hour. Your report is still here: send it again later.',
        es: 'Demasiados informes desde esta conexión en la última hora. Tu informe sigue aquí: envíalo más tarde.',
      },
      'report.sentTitle': { en: 'Thanks, your report is in', es: 'Gracias, hemos recibido tu informe' },
      'report.sentBody': {
        en: "An editor checks it against the sources. You'll see what happened to it under My submissions › Reports, and on this page.",
        es: 'Un editor lo comprueba con las fuentes. Verás qué pasó con él en Mis envíos › Informes y en esta página.',
      },
      'report.youSuggested': { en: 'You suggested {value}', es: 'Sugeriste {value}' },
      'report.done': { en: 'Done', es: 'Listo' },
      'report.seeReports': { en: 'See your reports', es: 'Ver tus informes' },
      'report.existingBody': {
        en: "You already reported this coin. Editors read every report, so there's no need to send it again.",
        es: 'Ya informaste de esta moneda. Los editores leen todos los informes, así que no hace falta enviarlo otra vez.',
      },
      'report.sentOn': { en: 'Sent {date}', es: 'Enviado el {date}' },
      'report.another': { en: 'Report a different problem', es: 'Informar de otro problema' },
      'report.discardTitle': { en: 'Discard your report?', es: '¿Descartar tu informe?' },
      'report.discard': { en: 'Discard', es: 'Descartar' },
      'report.keepEditing': { en: 'Keep editing', es: 'Seguir editando' },
      'report.cardLabel': { en: 'Your reports on this coin', es: 'Tus informes sobre esta moneda' },
      'report.cardItem': { en: 'Your report: {category}', es: 'Tu informe: {category}' },
      'report.cardFixedHint': {
        en: 'The page shows the new value once the catalog is updated.',
        es: 'La página muestra el valor nuevo cuando se actualiza el catálogo.',
      },
      'report.seeAll': { en: 'See all your reports', es: 'Ver todos tus informes' },
      'report.status.open': { en: 'Open', es: 'Abierto' },
      'report.status.fixed': { en: 'Fixed', es: 'Corregido' },
      'report.status.wont_fix': { en: "Won't fix", es: 'No se corregirá' },
      'report.status.duplicate': { en: 'Duplicate', es: 'Duplicado' },
      'myReports.tabCoins': { en: 'Coins', es: 'Monedas' },
      'myReports.tabReports': { en: 'Reports', es: 'Informes' },
      'myReports.line': { en: '{category} · {date}', es: '{category} · {date}' },
      'myReports.lineSuggested': {
        en: '{category} · You suggested {value} · {date}',
        es: '{category} · Sugeriste {value} · {date}',
      },
      'myReports.editor': { en: 'Editor:', es: 'Editor:' },
      'myReports.empty': {
        en: "You haven't reported any data issues yet. You can report one from any coin's page.",
        es: 'Todavía no has informado de ningún error en los datos. Puedes hacerlo desde la página de cualquier moneda.',
      },
      'myReports.errorLoading': {
        en: 'Something went wrong loading your reports. Please try again.',
        es: 'Algo salió mal al cargar tus informes. Inténtalo de nuevo.',
      },
      'adminReports.title': { en: 'Admin', es: 'Administración' },
      'adminReports.tabSubmissions': { en: 'Submissions', es: 'Envíos' },
      'adminReports.tabReports': { en: 'Reports', es: 'Informes' },
      'adminReports.openPill': { en: '{n} open', es: '{n} abiertos' },
      'adminReports.status': { en: 'Status', es: 'Estado' },
      'adminReports.filterAll': { en: 'All', es: 'Todos' },
      'adminReports.category': { en: 'Category', es: 'Categoría' },
      'adminReports.allCategories': { en: 'All categories', es: 'Todas las categorías' },
      'adminReports.notice': {
        en: 'Reports never change the catalog. To fix one, correct the coin in its fixture file (and its saved source), run the import, then mark the report Fixed. The reporter sees "Fixed" with your reply; the page shows the new value after the import.',
        es: 'Los informes nunca cambian el catálogo. Para corregir uno, corrige la moneda en su archivo de fixtures (y su fuente guardada), ejecuta la importación y marca el informe como corregido. Quien informó ve «Corregido» con tu respuesta; la página muestra el valor nuevo tras la importación.',
      },
      'adminReports.summary': {
        en: '{coins} coins · {reports} reports · oldest first',
        es: '{coins} monedas · {reports} informes · los más antiguos primero',
      },
      'adminReports.summaryOne': {
        en: '1 coin · 1 report · oldest first',
        es: '1 moneda · 1 informe · los más antiguos primero',
      },
      'adminReports.summaryOneCoin': {
        en: '1 coin · {reports} reports · oldest first',
        es: '1 moneda · {reports} informes · los más antiguos primero',
      },
      'adminReports.truncated': { en: '· showing the oldest 200', es: '· se muestran los 200 más antiguos' },
      'adminReports.countOpen': { en: '{n} open', es: '{n} abiertos' },
      'adminReports.countOther': { en: '{n} reports', es: '{n} informes' },
      'adminReports.countOne': { en: '1 report', es: '1 informe' },
      'adminReports.fromFixtures': { en: 'From fixtures', es: 'De fixtures' },
      'adminReports.userSubmitted': { en: 'User-submitted', es: 'Enviada por un usuario' },
      'adminReports.userSubmittedNote': {
        en: "This coin came from a user submission. If no fixture file has it, the import can't correct it: add it to a fixture (the next import then updates it), or close the report with a reply.",
        es: 'Esta moneda llegó como envío de un usuario. Si ningún archivo de fixtures la tiene, la importación no puede corregirla: añádela a un fixture (la siguiente importación la actualizará) o cierra el informe con una respuesta.',
      },
      'adminReports.openCoin': { en: 'Open coin page', es: 'Abrir la página de la moneda' },
      'adminReports.photos': { en: 'Photos: {kinds}', es: 'Fotos: {kinds}' },
      'adminReports.photosNone': { en: 'No photos', es: 'Sin fotos' },
      'adminReports.photoObverse': { en: 'obverse', es: 'anverso' },
      'adminReports.photoReverse': { en: 'reverse', es: 'reverso' },
      'adminReports.photoTwoSided': { en: 'two-sided', es: 'ambas caras' },
      'adminReports.markFixed': { en: 'Mark fixed', es: 'Marcar corregido' },
      'adminReports.markWontFix': { en: "Won't fix", es: 'No se corregirá' },
      'adminReports.markDuplicate': { en: 'Duplicate', es: 'Duplicado' },
      'adminReports.confirmFixed': { en: 'Mark fixed', es: 'Marcar corregido' },
      'adminReports.confirmWontFix': { en: "Mark won't fix", es: 'Marcar «no se corregirá»' },
      'adminReports.confirmDuplicate': { en: 'Mark duplicate', es: 'Marcar duplicado' },
      'adminReports.reopen': { en: 'Reopen', es: 'Reabrir' },
      'adminReports.replyLabel': { en: 'Reply to the reporter (optional)', es: 'Respuesta para quien informó (opcional)' },
      'adminReports.fixedHint': {
        en: 'Fixed in fixtures, live after the next import.',
        es: 'Corregido en fixtures; visible tras la próxima importación.',
      },
      'adminReports.emptyOpenTitle': { en: 'No open reports', es: 'No hay informes abiertos' },
      'adminReports.emptyOpenBody': {
        en: 'When a collector reports a data issue, it shows up here, grouped by coin.',
        es: 'Cuando alguien informa de un error en los datos, aparece aquí, agrupado por moneda.',
      },
      'adminReports.emptyFiltered': { en: 'No reports match these filters.', es: 'Ningún informe coincide con estos filtros.' },
      'adminReports.liveFixed': { en: 'Report marked fixed.', es: 'Informe marcado como corregido.' },
      'adminReports.liveWontFix': { en: "Report marked won't fix.", es: 'Informe marcado como «no se corregirá».' },
      'adminReports.liveDuplicate': { en: 'Report marked duplicate.', es: 'Informe marcado como duplicado.' },
      'adminReports.liveReopened': { en: 'Report reopened.', es: 'Informe reabierto.' },
    };

    const SAME_IN_BOTH = ['report.no', 'report.counter', 'myReports.line', 'myReports.editor'];

    it('has exactly the keys of the brief Copy table plus the four extra keys, in both reports files', () => {
      const keys = Object.keys(REPORTS_COPY).sort();
      expect(Object.keys(enReports).sort()).toEqual(keys);
      expect(Object.keys(esReports).sort()).toEqual(keys);
    });

    it('defines every key with the exact EN and ES text, in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(REPORTS_COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps every key in the reports area files', () => {
      for (const [key, text] of Object.entries(REPORTS_COPY)) {
        expect((enReports as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esReports as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of Object.keys(REPORTS_COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['report.now'])).toEqual(['{value}']);
      expect(placeholders(en['report.counter'])).toEqual(['{max}', '{n}']);
      expect(placeholders(en['adminReports.summary'])).toEqual(['{coins}', '{reports}']);
      expect(placeholders(en['adminReports.summaryOne'])).toEqual([]);
      expect(placeholders(en['adminReports.summaryOneCoin'])).toEqual(['{reports}']);
      expect(placeholders(en['myReports.lineSuggested'])).toEqual(['{category}', '{date}', '{value}']);
    });

    it('translates every key into Spanish text that differs from the English, except the four that read the same', () => {
      for (const key of Object.keys(REPORTS_COPY)) {
        if (SAME_IN_BOTH.includes(key)) continue;
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('writes the key-date category key with an underscore and the status keys the same way', () => {
      expect(en['report.category.key_date']).toBeDefined();
      expect(en['report.category.photo_licence']).toBeDefined();
      expect(en['report.category.mint_mark']).toBeDefined();
      expect(en['report.status.wont_fix']).toBeDefined();
    });

    it('changes admin.submissionsTitle to "Admin" / "Administración"', () => {
      expect(en['admin.submissionsTitle']).toBe('Admin');
      expect(es['admin.submissionsTitle']).toBe('Administración');
      expect((enCatalog as Record<string, string>)['admin.submissionsTitle']).toBe('Admin');
      expect((esCatalog as Record<string, string>)['admin.submissionsTitle']).toBe('Administración');
    });

    it('changes settings.deleteAccountWhatIsDeleted to name the data reports', () => {
      expect(en['settings.deleteAccountWhatIsDeleted']).toBe(
        'This permanently deletes your sets, your collection, your feedback and your data reports.',
      );
      expect(es['settings.deleteAccountWhatIsDeleted']).toBe(
        'Esto elimina de forma permanente tus colecciones, tus monedas registradas, tus comentarios y tus informes de datos.',
      );
      expect((enAccount as Record<string, string>)['settings.deleteAccountWhatIsDeleted']).toBe(
        en['settings.deleteAccountWhatIsDeleted'],
      );
    });

    it('appends the data-report sentence to privacy.storedBody, before "Nothing else."', () => {
      expect(en['privacy.storedBody']).toContain(
        'and the copies, prices and private notes you save for them. If you report a data issue on a coin, we keep the report (its category, your note, any link and suggested value) with your account; only you and the catalog editors see it, and it is deleted with your account. Nothing else.',
      );
      expect(es['privacy.storedBody']).toContain(
        'Si informas de un error en los datos de una moneda, guardamos el informe (su categoría, tu nota, el enlace y el valor sugerido) con tu cuenta; solo tú y los editores del catálogo lo veis, y se borra con tu cuenta. Nada más.',
      );
    });

    // run_20261219_180632: expected change. The bracketed list now ends with the stats page, with none of its numbers.
    it('adds the data report and the stats page to the analytics list in privacy.analyticsBody, and keeps the rest', () => {
      expect(en['privacy.analyticsBody']).toContain(
        '(signing up, pressing a sign-up button on a checklist, set or coin page, creating or copying a set, marking coins owned, printing or downloading a want list, printing a checklist or a collector’s set, catalog searches that find nothing, and sending a data report, with its category only, and opening your stats page, with none of its numbers)',
      );
      expect(es['privacy.analyticsBody']).toContain(
        'búsquedas en el catálogo sin resultados, y el envío de un informe de datos, solo con su categoría, y abrir tu página de estadísticas, sin ninguno de sus números)',
      );
      expect(en['privacy.analyticsBody']).toContain('40 characters');
      expect(es['privacy.analyticsBody']).toContain('40 caracteres');
      expect(en['privacy.analyticsBody']).toContain('PostHog');
    });
  });

  describe('run_20261219_180632 criteria #3, #22: stats area copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'stats.title': { en: 'Your stats', es: 'Tus estadísticas' },
      'stats.openLink': { en: 'See your stats', es: 'Ver tus estadísticas' },
      'stats.loadingLabel': { en: 'Loading your stats', es: 'Cargando tus estadísticas' },
      'stats.errorTitle': { en: 'We couldn’t load your stats.', es: 'No pudimos cargar tus estadísticas.' },
      'stats.errorBody': {
        en: 'Check your connection and try again.',
        es: 'Revisa tu conexión e inténtalo de nuevo.',
      },
      'stats.retry': { en: 'Try again', es: 'Intentar de nuevo' },
      'stats.emptyTitle': { en: 'No numbers yet', es: 'Aún no hay números' },
      'stats.emptyBody': {
        en: 'Mark coins as owned in any of your sets, or import the list you already keep in a spreadsheet. Your stats appear here.',
        es: 'Marca monedas como tuyas en cualquiera de tus colecciones o importa la lista que ya llevas en una hoja de cálculo. Tus estadísticas aparecerán aquí.',
      },
      'stats.summaryLabel': { en: 'Summary', es: 'Resumen' },
      'stats.tileCoinsOne': { en: 'coin', es: 'moneda' },
      'stats.tileCoinsOther': { en: 'coins', es: 'monedas' },
      'stats.tileThisYear': { en: 'added this year', es: 'añadidas este año' },
      'stats.tileWeight': { en: 'total weight, all copies', es: 'peso total, todos los ejemplares' },
      'stats.tilePaid': { en: 'paid', es: 'pagados' },
      'stats.tilePaidPlusOne': { en: 'paid, plus {amount}', es: 'pagados, más {amount}' },
      'stats.tilePaidPlusMany': { en: 'paid, plus {n} more currencies', es: 'pagados, más otras {n} divisas' },
      'stats.sectionLabel': { en: 'Section', es: 'Sección' },
      'stats.section.progress': { en: 'Progress', es: 'Progreso' },
      'stats.section.countries': { en: 'Countries and years', es: 'Países y años' },
      'stats.section.metals': { en: 'Metals', es: 'Metales' },
      'stats.section.grades': { en: 'Grades', es: 'Conservación' },
      'stats.section.spending': { en: 'Spending', es: 'Gasto' },
      'stats.pickerLabel': { en: 'Show', es: 'Mostrar' },
      'stats.pickerAll': { en: 'Whole collection', es: 'Todas tus monedas' },
      'stats.ownCountOne': { en: 'You own 1 coin.', es: 'Tienes 1 moneda.' },
      'stats.ownCountOther': { en: 'You own {n} coins.', es: 'Tienes {n} monedas.' },
      'stats.biggestMonth': {
        en: 'The biggest month was {period}, with {n} added.',
        es: 'El mes con más altas fue {period}, con {n}.',
      },
      'stats.biggestQuarter': {
        en: 'The biggest quarter was {period}, with {n} added.',
        es: 'El trimestre con más altas fue {period}, con {n}.',
      },
      'stats.biggestYear': {
        en: 'The biggest year was {period}, with {n} added.',
        es: 'El año con más altas fue {period}, con {n}.',
      },
      'stats.quarter': { en: 'Q{q} {year}', es: 'T{q} {year}' },
      'stats.allOnOneDay': { en: 'They were all added on {date}.', es: 'Todas se añadieron el {date}.' },
      'stats.allInOneMonth': { en: 'They were all added in {period}.', es: 'Todas se añadieron en {period}.' },
      'stats.chartLater': {
        en: 'The chart starts once you add coins in another month.',
        es: 'El gráfico empieza cuando añadas monedas en otro mes.',
      },
      'stats.legendAddedMonth': { en: 'added that month', es: 'añadidas ese mes' },
      'stats.legendAddedQuarter': { en: 'added that quarter', es: 'añadidas ese trimestre' },
      'stats.legendAddedYear': { en: 'added that year', es: 'añadidas ese año' },
      'stats.legendBefore': { en: 'already owned', es: 'ya las tenías' },
      'stats.bigDay': {
        en: '{n} coins were added in one day, {date}.',
        es: '{n} monedas se añadieron en un solo día, el {date}.',
      },
      'stats.noteAll': {
        en: 'Built from the date each coin was last marked owned. Marking a coin again restarts its date, and coins you removed are not shown.',
        es: 'Se calcula con la fecha en que marcaste cada moneda como tuya por última vez. Si la vuelves a marcar, la fecha empieza de nuevo, y las monedas que quitaste no aparecen.',
      },
      'stats.noteSet': {
        en: 'Uses the coins in this set today. A coin you added to the set later counts from the day you owned it.',
        es: 'Usa las monedas que esta colección tiene hoy. Una moneda que añadiste después cuenta desde el día en que la tuviste.',
      },
      'stats.setComplete': {
        en: '{set} is {percent} complete: {n} of {total} coins.',
        es: '{set} está al {percent}: {n} de {total} monedas.',
      },
      'stats.setNoneOwned': {
        en: 'You don’t own any coins from this set yet.',
        es: 'Aún no tienes ninguna moneda de esta colección.',
      },
      'stats.milestoneNotReached': { en: 'Not reached yet', es: 'Aún no' },
      'stats.milestonesLabel': { en: 'Milestones', es: 'Hitos' },
      'stats.showTable': { en: 'Show as table', es: 'Ver como tabla' },
      'stats.hideTable': { en: 'Hide table', es: 'Ocultar tabla' },
      'stats.colPeriod': { en: 'Period', es: 'Periodo' },
      'stats.colAdded': { en: 'Added', es: 'Añadidas' },
      'stats.colTotal': { en: 'Total', es: 'Total' },
      'stats.colComplete': { en: 'Complete', es: 'Completado' },
      'stats.colDecade': { en: 'Decade', es: 'Década' },
      'stats.colCoins': { en: 'Coins', es: 'Monedas' },
      'stats.colPaid': { en: 'Paid', es: 'Pagado' },
      'stats.chartProgressAlt': {
        en: 'Coins owned at the end of each period, from {first} in {firstPeriod} to {last} in {lastPeriod}.',
        es: 'Monedas que tenías al final de cada periodo: de {first} en {firstPeriod} a {last} en {lastPeriod}.',
      },
      'stats.chartSetAlt': {
        en: 'Completion of {set} at the end of each period, from {first} in {firstPeriod} to {last} in {lastPeriod}.',
        es: 'Progreso de {set} al final de cada periodo: de {first} en {firstPeriod} a {last} en {lastPeriod}.',
      },
      'stats.chartYearsAlt': {
        en: 'Coins by decade of issue. The {decade}s have the most, {n}.',
        es: 'Monedas por década de emisión. La de {decade} tiene más: {n}.',
      },
      'stats.chartSpendingAlt': {
        en: 'Paid per period in {currency}. The highest is {period}, {amount}.',
        es: 'Pagado por periodo en {currency}. El más alto es {period}, {amount}.',
      },
      'stats.recentTitle': { en: 'Recent activity', es: 'Actividad reciente' },
      'stats.thisMonth': { en: 'this month', es: 'este mes' },
      'stats.thisYear': { en: 'this year', es: 'este año' },
      'stats.perWeek': { en: 'a week on average', es: 'por semana de media' },
      'stats.perWeekNoteOne': {
        en: 'The average leaves out {date}, when {n} coins were added in one day.',
        es: 'La media no cuenta el {date}, cuando se añadieron {n} monedas en un solo día.',
      },
      'stats.perWeekNoteMany': {
        en: 'The average leaves out {days} days when {min} or more coins were added.',
        es: 'La media no cuenta {days} días en los que se añadieron {min} monedas o más.',
      },
      'stats.countryTitle': { en: 'By country', es: 'Por país' },
      'stats.countryTop': {
        en: 'Your top country is {country}, with {n} of your {total} coins.',
        es: 'Tu país con más monedas es {country}, con {n} de {total}.',
      },
      'stats.countryAll': { en: 'All your coins are from {country}.', es: 'Todas tus monedas son de {country}.' },
      'stats.otherCountries': { en: 'Other ({n} countries)', es: 'Otros ({n} países)' },
      'stats.otherDenominations': { en: 'Other ({n} denominations)', es: 'Otras ({n} denominaciones)' },
      'stats.otherMetals': { en: 'Other ({n} materials)', es: 'Otros ({n} materiales)' },
      'stats.rowOpensOne': {
        en: '{label}, 1 coin. Open in Collection',
        es: '{label}, 1 moneda. Abrir en Colección',
      },
      'stats.rowOpensOther': {
        en: '{label}, {n} coins. Open in Collection',
        es: '{label}, {n} monedas. Abrir en Colección',
      },
      'stats.denominationTitle': { en: 'By denomination', es: 'Por denominación' },
      'stats.denominationCountry': { en: 'Country', es: 'País' },
      'stats.yearsTitle': { en: 'By issue year', es: 'Por año de emisión' },
      'stats.yearsTopOne': {
        en: 'Your biggest decade is the {decade}s, with 1 coin.',
        es: 'Tu década con más monedas es la de {decade}, con 1 moneda.',
      },
      'stats.yearsTopOther': {
        en: 'Your biggest decade is the {decade}s, with {n} coins.',
        es: 'Tu década con más monedas es la de {decade}, con {n} monedas.',
      },
      'stats.yearsHint': { en: 'Choose a bar to see its coins.', es: 'Elige una barra para ver sus monedas.' },
      'stats.decade': { en: '{decade}s', es: '{decade}' },
      'stats.before': { en: 'Before {year}', es: 'Antes de {year}' },
      'stats.metalsTitle': { en: 'Metals and weight', es: 'Metales y peso' },
      'stats.metalTopOne': {
        en: '{metal} is your most common metal, in 1 coin.',
        es: '{metal} es tu metal más común, en 1 moneda.',
      },
      'stats.metalTopOther': {
        en: '{metal} is your most common metal, in {n} coins.',
        es: '{metal} es tu metal más común, en {n} monedas.',
      },
      'stats.metalNone': {
        en: 'None of your coins has a metal recorded.',
        es: 'Ninguna de tus monedas tiene un metal registrado.',
      },
      'stats.withoutDataOne': { en: '1 coin without this data.', es: '1 moneda sin este dato.' },
      'stats.withoutDataOther': { en: '{n} coins without this data.', es: '{n} monedas sin este dato.' },
      'stats.weightLabel': {
        en: 'total weight, counting all copies',
        es: 'peso total, contando todos los ejemplares',
      },
      'stats.weightMissingOne': {
        en: '1 coin has no weight recorded and is not included.',
        es: '1 moneda no tiene peso registrado y no se incluye.',
      },
      'stats.weightMissingOther': {
        en: '{n} coins have no weight recorded and are not included.',
        es: '{n} monedas no tienen peso registrado y no se incluyen.',
      },
      'stats.weightNone': {
        en: 'None of your coins has a weight recorded.',
        es: 'Ninguna de tus monedas tiene un peso registrado.',
      },
      'stats.gradesTop': {
        en: 'You graded {n} of {total} coins. {grade} is the most common grade.',
        es: 'Has indicado la conservación de {n} de {total} monedas. La más común es {grade}.',
      },
      'stats.gradesNone': {
        en: 'None of your coins has a grade yet.',
        es: 'Aún no has indicado la conservación de ninguna moneda.',
      },
      'stats.gradesHowTo': {
        en: 'Open a coin you own and choose Edit details to add its grade.',
        es: 'Abre una moneda que tengas y elige Editar detalles para añadir su conservación.',
      },
      'stats.ungraded': { en: 'Ungraded', es: 'Sin indicar' },
      'stats.belowMinOne': {
        en: '1 coin is below the minimum grade of one of your sets.',
        es: '1 moneda está por debajo de la conservación mínima de una de tus colecciones.',
      },
      'stats.belowMinOther': {
        en: '{n} coins are below the minimum grade of one of your sets.',
        es: '{n} monedas están por debajo de la conservación mínima de una de tus colecciones.',
      },
      'stats.belowMinUngraded': {
        en: 'A coin without a grade counts as below.',
        es: 'Una moneda sin conservación indicada cuenta como inferior.',
      },
      'stats.belowMinLink': { en: 'See “Upgrade wanted”', es: 'Ver “Por mejorar”' },
      'stats.currencyLabel': { en: 'Currency', es: 'Divisa' },
      'stats.pricedOne': {
        en: '1 coin has a price in {currency}.',
        es: '1 moneda tiene precio en {currency}.',
      },
      'stats.pricedOther': {
        en: '{n} coins have a price in {currency}.',
        es: '{n} monedas tienen precio en {currency}.',
      },
      'stats.pricedSeveral': {
        en: 'Coins with a price: {list}. Currencies are never converted.',
        es: 'Monedas con precio: {list}. Las divisas nunca se convierten.',
      },
      'stats.totalPaid': { en: 'total paid, all copies', es: 'total pagado, todos los ejemplares' },
      'stats.averagePaid': { en: 'average per coin', es: 'media por moneda' },
      'stats.mostExpensive': { en: 'most expensive:', es: 'la más cara:' },
      'stats.spendByMonth': { en: 'By month', es: 'Por mes' },
      'stats.spendByQuarter': { en: 'By quarter', es: 'Por trimestre' },
      'stats.spendByYear': { en: 'By year', es: 'Por año' },
      'stats.spendDateNote': {
        en: 'By the date each coin was marked owned, not the date you paid.',
        es: 'Según la fecha en que marcaste cada moneda como tuya, no la fecha en que la pagaste.',
      },
      'stats.spendBySet': { en: 'By set', es: 'Por colección' },
      'stats.spendSetNote': { en: 'A coin in two sets counts in both.', es: 'Una moneda que está en dos colecciones cuenta en ambas.' },
      'stats.moreSetsOne': { en: '1 more set not shown.', es: '1 colección más sin mostrar.' },
      'stats.moreSetsOther': { en: '{n} more sets not shown.', es: '{n} colecciones más sin mostrar.' },
      'stats.smallTitle': { en: 'Your collection so far', es: 'Tu colección hasta ahora' },
      'stats.smallCountries': { en: 'By country: {list}.', es: 'Por país: {list}.' },
      'stats.smallYears': { en: 'Issue years: {from} to {to}.', es: 'Años de emisión: de {from} a {to}.' },
      'stats.smallYear': { en: 'Issue year: {year}.', es: 'Año de emisión: {year}.' },
      'stats.smallMetals': { en: 'By metal: {list}.', es: 'Por metal: {list}.' },
      'stats.smallGraded': { en: 'Graded: {n} of {total}.', es: 'Con conservación indicada: {n} de {total}.' },
      'stats.smallNote': { en: 'Charts appear once you own {n} coins.', es: 'Los gráficos aparecen cuando tengas {n} monedas.' },
      'stats.importLine': {
        en: 'Keep some coins in a spreadsheet or another app?',
        es: '¿Tienes monedas en una hoja de cálculo u otra app?',
      },
      'stats.importLink': { en: 'Import them', es: 'Impórtalas' },
    };

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps every key in the stats area files, and the area holds nothing else', () => {
      for (const [key, text] of Object.entries(COPY)) {
        expect((enStats as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esStats as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
      expect(Object.keys(enStats).sort()).toEqual(Object.keys(COPY).sort());
      expect(Object.keys(esStats).sort()).toEqual(Object.keys(COPY).sort());
    });

    it('uses the same {placeholders} in en and es for every stats key', () => {
      for (const key of Object.keys(COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['stats.setComplete'])).toEqual(['{n}', '{percent}', '{set}', '{total}']);
      expect(placeholders(en['stats.yearsTopOther'])).toEqual(['{decade}', '{n}']);
      expect(placeholders(en['stats.yearsTopOne'])).toEqual(['{decade}']);
      expect(placeholders(en['stats.metalTopOther'])).toEqual(['{metal}', '{n}']);
      expect(placeholders(en['stats.perWeekNoteMany'])).toEqual(['{days}', '{min}']);
      expect(placeholders(en['stats.tileCoinsOne'])).toEqual([]);
    });

    it('uses curly quotes where the brief does', () => {
      expect(en['stats.errorTitle']).toContain('’');
      expect(en['stats.setNoneOwned']).toContain('’');
      expect(en['stats.belowMinLink']).toContain('“');
      expect(en['stats.belowMinLink']).toContain('”');
      expect(es['stats.belowMinLink']).toContain('“');
    });

    it('translates the stats copy into Spanish text that differs from the English, apart from a few shared words', () => {
      const SAME = ['stats.colTotal'];
      for (const key of Object.keys(COPY)) {
        if (SAME.includes(key)) continue;
        expect(es[key], key).not.toBe(en[key]);
      }
    });

    it('does not name the stats page in any other area, and reuses grade.short.* for grades', () => {
      for (const area of ['common', 'collection', 'want-list'] as const) {
        const stray = Object.keys(EN_AREAS[area]).filter((key) => key.startsWith('stats.'));
        expect(stray, `stats keys in ${area}`).toEqual([]);
      }
      expect(en['grade.short.UNC']).toBe('UNC');
    });
  });

  describe('run_20261223_071218 criterion 29: Quick add copy and the set page toast', () => {
    const QUICK_ADD_COPY: Record<string, { en: string; es: string }> = {
      'quickAdd.title': { en: 'Quick add', es: 'Añadir rápido' },
      'quickAdd.tabOne': { en: 'One coin', es: 'Una moneda' },
      'quickAdd.tabRoll': { en: 'A roll or pile', es: 'Un rollo o montón' },
      'quickAdd.searchLabel': { en: 'Find a coin', es: 'Buscar una moneda' },
      'quickAdd.searchPlaceholder': { en: 'Try 1921 D or morgan 1921', es: 'Prueba 1921 D o morgan 1921' },
      'quickAdd.typeLabel': { en: 'Find a coin type', es: 'Buscar un tipo de moneda' },
      'quickAdd.typePlaceholder': { en: 'Coin type, e.g. Lincoln', es: 'Tipo de moneda, p. ej. Lincoln' },
      'quickAdd.recentTypes': { en: 'Recent coin types', es: 'Tipos de moneda recientes' },
      'quickAdd.recentSets': { en: 'Recent sets', es: 'Colecciones recientes' },
      'quickAdd.popularTypes': { en: 'Popular coin types', es: 'Tipos de moneda populares' },
      'quickAdd.allTypes': { en: 'All coin types', es: 'Todos los tipos de moneda' },
      'quickAdd.hintTitle': { en: 'Type what is on the coin', es: 'Escribe lo que pone en la moneda' },
      'quickAdd.hintBody': {
        en: 'A year, a mint mark or a name, in any order.',
        es: 'Un año, una ceca o un nombre, en cualquier orden.',
      },
      'quickAdd.ownedOf': { en: '{owned} of {total} owned', es: '{owned} de {total} en posesión' },
      'quickAdd.missingOne': { en: '1 missing', es: 'Falta 1' },
      'quickAdd.missing': { en: '{n} missing', es: 'Faltan {n}' },
      'quickAdd.missingHint': { en: 'Add the ones you have.', es: 'Añade las que tengas.' },
      'quickAdd.nothingMissing': {
        en: 'Nothing missing. This set is complete.',
        es: 'No falta nada. Esta colección está completa.',
      },
      'quickAdd.bestMatch': { en: 'Best match', es: 'Mejor resultado' },
      'quickAdd.moreFrom': { en: 'More from {year}', es: 'Más de {year}' },
      'quickAdd.otherFrom': { en: 'Other coins from {year}', es: 'Otras monedas de {year}' },
      'quickAdd.coinsOne': { en: '1 coin', es: '1 moneda' },
      'quickAdd.coins': { en: '{n} coins', es: '{n} monedas' },
      'quickAdd.narrow': {
        en: 'Showing 20 of {n}. Add a year to narrow it down.',
        es: 'Mostrando 20 de {n}. Añade un año para acotar.',
      },
      'quickAdd.noMintMark': { en: 'no mint mark', es: 'sin ceca' },
      'quickAdd.add': { en: 'Add', es: 'Añadir' },
      'quickAdd.addLabel': { en: 'Add {coin}', es: 'Añadir {coin}' },
      'quickAdd.plusOneLabel': { en: 'Add another copy of {coin}', es: 'Añadir otro ejemplar de {coin}' },
      'quickAdd.added': { en: '✓ Added', es: '✓ Añadida' },
      'quickAdd.owned': { en: '✓ Owned', es: '✓ En posesión' },
      'quickAdd.rowFailed': { en: 'Couldn’t save this coin', es: 'No se pudo guardar esta moneda' },
      'quickAdd.footerEmpty': { en: 'Each coin is saved as you add it.', es: 'Cada moneda se guarda al añadirla.' },
      'quickAdd.footerOne': { en: '1 coin added.', es: '1 moneda añadida.' },
      'quickAdd.footer': { en: '{n} coins added.', es: '{n} monedas añadidas.' },
      'quickAdd.footerSaved': { en: 'Saved as you go.', es: 'Se guarda al momento.' },
      'quickAdd.done': { en: 'Done', es: 'Listo' },
      'quickAdd.noMatch': { en: 'No coin matches “{q}”', es: 'Ninguna moneda coincide con «{q}»' },
      'quickAdd.noMatchBody': {
        en: 'Check the mint mark, or add the coin to the catalog yourself.',
        es: 'Revisa la ceca o añade tú la moneda al catálogo.',
      },
      'quickAdd.noTypeMatch': { en: 'No coin type matches “{q}”', es: 'Ningún tipo de moneda coincide con «{q}»' },
      'quickAdd.loadFailed': { en: 'Couldn’t load this.', es: 'No se pudo cargar.' },
      'quickAdd.undoBody': {
        en: 'The details you saved for this coin are deleted too.',
        es: 'También se borran los detalles que guardaste para esta moneda.',
      },
      'quickAdd.detailsHint': {
        en: 'Already saved to your collection. Everything here is optional.',
        es: 'Ya está guardada en tu colección. Todo esto es opcional.',
      },
      'quickAdd.saveDetails': { en: 'Save details', es: 'Guardar detalles' },
      'quickAdd.rollHintDate': {
        en: 'Tap a date once for each coin in your pile.',
        es: 'Toca una fecha una vez por cada moneda del montón.',
      },
      'quickAdd.rollHintDesign': {
        en: 'Tap a design once for each coin in your pile.',
        es: 'Toca un diseño una vez por cada moneda del montón.',
      },
      'quickAdd.changeType': { en: 'Change coin type', es: 'Cambiar tipo de moneda' },
      'quickAdd.goToYear': { en: 'Go to year', es: 'Ir al año' },
      'quickAdd.colYear': { en: 'Year', es: 'Año' },
      'quickAdd.colDesign': { en: 'Design', es: 'Diseño' },
      'quickAdd.colNoMark': { en: 'No mark', es: 'Sin ceca' },
      'quickAdd.have': { en: 'have {n}', es: 'tienes {n}' },
      'quickAdd.willHave': { en: 'You have {n}, will have {m}', es: 'Tienes {n}, tendrás {m}' },
      'quickAdd.newToYou': { en: 'New to you', es: 'Nueva para ti' },
      'quickAdd.save': { en: 'Save', es: 'Guardar' },
      'quickAdd.saveOne': { en: 'Save 1 coin', es: 'Guardar 1 moneda' },
      'quickAdd.saveMany': { en: 'Save {n} coins', es: 'Guardar {n} monedas' },
      'quickAdd.saving': { en: 'Saving…', es: 'Guardando…' },
      'quickAdd.rollFailed': {
        en: 'Couldn’t save. Your numbers are still here. Check your connection and try again.',
        es: 'No se pudo guardar. Tus cantidades siguen aquí. Revisa tu conexión e inténtalo de nuevo.',
      },
      'quickAdd.savedOne': { en: '1 coin added', es: '1 moneda añadida' },
      'quickAdd.saved': { en: '{n} coins added', es: '{n} monedas añadidas' },
      'quickAdd.savedDates': {
        en: '{type} · {n} dates, {m} new to you',
        es: '{type} · {n} fechas, {m} nuevas para ti',
      },
      'quickAdd.savedDesigns': {
        en: '{type} · {n} designs, {m} new to you',
        es: '{type} · {n} diseños, {m} nuevos para ti',
      },
      'quickAdd.another': { en: 'Add another roll', es: 'Añadir otro rollo' },
      'quickAdd.discardOne': { en: 'Discard 1 coin?', es: '¿Descartar 1 moneda?' },
      'quickAdd.discard': { en: 'Discard {n} coins?', es: '¿Descartar {n} monedas?' },
      'quickAdd.discardBody': { en: 'You haven’t saved this roll yet.', es: 'Aún no has guardado este rollo.' },
      // Extra keys (plan.md § Approach §11, assumption 7).
      'quickAdd.savedDatesOne': {
        en: '{type} · 1 date, {m} new to you',
        es: '{type} · 1 fecha, {m} nuevas para ti',
      },
      'quickAdd.savedDesignsOne': {
        en: '{type} · 1 design, {m} new to you',
        es: '{type} · 1 diseño, {m} nuevos para ti',
      },
      'quickAdd.capReached': {
        en: 'Nothing was saved: a coin would go past 9,999 copies. The numbers were lowered to what fits.',
        es: 'No se guardó nada: una moneda pasaría de 9.999 ejemplares. Hemos bajado las cantidades a lo que cabe.',
      },
      'quickAdd.undoFailed': { en: 'Couldn’t undo. Try again.', es: 'No se pudo deshacer. Inténtalo de nuevo.' },
      'quickAdd.cellLabel': {
        en: '{coin}: {n} in this roll, you have {have}',
        es: '{coin}: {n} en este rollo, tienes {have}',
      },
      'quickAdd.minusLabel': { en: 'Remove one {coin}', es: 'Quitar una: {coin}' },
      'quickAdd.plusLabel': { en: 'Add one {coin}', es: 'Añadir una: {coin}' },
      'quickAdd.countLabel': { en: 'Number of {coin} in this roll', es: 'Cantidad de {coin} en este rollo' },
      // run_20261225_144813: shown when Quick add is tapped offline.
      'quickAdd.offline': { en: 'Quick add needs a connection.', es: 'Añadir rápido necesita conexión.' },
    };

    const SET_PAGE_COPY: Record<string, { en: string; es: string }> = {
      'setPage.toastOwned': { en: '{coin} owned', es: '{coin} en posesión' },
      'setPage.toastUnowned': { en: '{coin} marked as missing', es: '{coin} marcada como faltante' },
    };

    const ALL_COPY = { ...QUICK_ADD_COPY, ...SET_PAGE_COPY };

    it('has exactly the brief Copy table keys and the extra keys in both quick-add files', () => {
      const keys = Object.keys(QUICK_ADD_COPY).sort();
      expect(Object.keys(enQuickAdd).sort()).toEqual(keys);
      expect(Object.keys(esQuickAdd).sort()).toEqual(keys);
    });

    it('defines every key with the exact EN and ES text in the merged dictionaries', () => {
      for (const [key, text] of Object.entries(ALL_COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });

    it('keeps the two setPage.toast* keys in the sets area files', () => {
      for (const [key, text] of Object.entries(SET_PAGE_COPY)) {
        expect((enSets as Record<string, string>)[key], `en ${key}`).toBe(text.en);
        expect((esSets as Record<string, string>)[key], `es ${key}`).toBe(text.es);
      }
    });

    it('uses the same {placeholders} in en and es for every key', () => {
      for (const key of Object.keys(ALL_COPY)) {
        expect(placeholders(es[key]), `placeholders of ${key}`).toEqual(placeholders(en[key]));
      }
      expect(placeholders(en['quickAdd.ownedOf'])).toEqual(['{owned}', '{total}']);
      expect(placeholders(en['quickAdd.savedDates'])).toEqual(['{m}', '{n}', '{type}']);
      expect(placeholders(en['quickAdd.savedDatesOne'])).toEqual(['{m}', '{type}']);
      expect(placeholders(en['quickAdd.cellLabel'])).toEqual(['{coin}', '{have}', '{n}']);
      expect(placeholders(en['quickAdd.footerOne'])).toEqual([]);
    });

    it('never calls the feature "Add coins"', () => {
      for (const key of Object.keys(QUICK_ADD_COPY)) {
        expect(en[key], `en ${key}`).not.toMatch(/add coins/i);
        expect(es[key], `es ${key}`).not.toMatch(/añadir monedas/i);
      }
    });
  });

  describe('run_20261225_144813 criterion 34: offline want lists and install copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'wantList.savedOffline': { en: 'Offline. Saved {date}.', es: 'Sin conexión. Guardada el {date}.' },
      'wantList.savedNotRefreshed': {
        en: 'Couldn’t refresh. Saved {date}.',
        es: 'No se pudo actualizar. Guardada el {date}.',
      },
      'wantList.notSaved': {
        en: 'This list isn’t saved on this device. Open it once while you’re online.',
        es: 'Esta lista no está guardada en este dispositivo. Ábrela una vez con conexión.',
      },
      'wantList.savedListsTitle': { en: 'Saved want lists', es: 'Listas de faltantes guardadas' },
      'wantList.savedListsIntro': {
        en: 'You can read these lists without a connection.',
        es: 'Puedes leer estas listas sin conexión.',
      },
      'wantList.savedListsEmpty': {
        en: 'No want lists are saved on this device. Open one while you’re online to save it.',
        es: 'No hay listas de faltantes guardadas en este dispositivo. Abre una con conexión para guardarla.',
      },
      'wantList.savedOn': { en: 'Saved {date}', es: 'Guardada el {date}' },
      'settings.installTitle': { en: 'Install the app', es: 'Instalar la app' },
      'settings.installBody': {
        en: 'Open Coin Companion from your home screen and read your saved want lists without a connection.',
        es: 'Abre Coin Companion desde tu pantalla de inicio y lee tus listas de faltantes guardadas sin conexión.',
      },
      'settings.installButton': { en: 'Install', es: 'Instalar' },
      'settings.installStepShare': { en: 'Tap Share in your browser.', es: 'Toca Compartir en tu navegador.' },
      'settings.installStepAdd': {
        en: 'Choose “Add to Home Screen”.',
        es: 'Elige «Añadir a pantalla de inicio».',
      },
      'settings.installNote': {
        en: 'The installed app has its own storage: sign in there and open each list once while you’re online.',
        es: 'La app instalada tiene su propio almacenamiento: inicia sesión en ella y abre cada lista una vez con conexión.',
      },
      'quickAdd.offline': { en: 'Quick add needs a connection.', es: 'Añadir rápido necesita conexión.' },
      'privacy.savedListsBody': {
        en: 'Want lists you open are saved on your device and removed when you sign out.',
        es: 'Las listas de faltantes que abres se guardan en tu dispositivo y se eliminan al cerrar sesión.',
      },
    };

    it('defines the fifteen strings with the exact EN and ES text', () => {
      expect(Object.keys(COPY)).toHaveLength(15);
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });
  });

  describe('run_20261226_165951 criterion 33: marking coins and unsaved marks copy', () => {
    const COPY: Record<string, { en: string; es: string }> = {
      'wantList.markCoins': { en: 'Mark coins', es: 'Marcar monedas' },
      'wantList.markDone': { en: 'Done', es: 'Listo' },
      'wantList.markCoinLabel': { en: 'Mark {coin} as owned', es: 'Marcar {coin} como en posesión' },
      'wantList.markedToast': { en: 'Marked {coin} as owned.', es: 'Se marcó {coin} como en posesión.' },
      'wantList.markFailed': {
        en: 'Couldn’t mark {coin}. It can’t be saved on this device.',
        es: 'No se pudo marcar {coin}. No se puede guardar en este dispositivo.',
      },
      'wantList.waitingOne': { en: '1 coin waiting to be saved', es: '1 moneda pendiente de guardar' },
      'wantList.waitingOther': { en: '{n} coins waiting to be saved', es: '{n} monedas pendientes de guardar' },
      'wantList.droppedTitle': {
        en: 'These coins couldn’t be saved because they’re no longer in the catalog:',
        es: 'No se pudieron guardar estas monedas porque ya no están en el catálogo:',
      },
      'nav.logOutTitle': { en: 'Log out?', es: '¿Cerrar sesión?' },
      'nav.logOutLosesOne': {
        en: '1 marked coin hasn’t been saved yet. If you log out now, it will be lost.',
        es: '1 moneda marcada aún no se ha guardado. Si cierras sesión ahora, se perderá.',
      },
      'nav.logOutLosesOther': {
        en: '{n} marked coins haven’t been saved yet. If you log out now, they will be lost.',
        es: '{n} monedas marcadas aún no se han guardado. Si cierras sesión ahora, se perderán.',
      },
      'nav.loggingOut': { en: 'Logging out…', es: 'Cerrando sesión…' },
      'privacy.markedCoinsBody': {
        en: 'Coins you mark as owned on a want list are kept on your device, under your account, until they are saved: the coin’s id, its label and the time you marked it. That record can stay for a while after the coin is saved, so older saved lists stay correct. It is removed when you sign out or delete your account. If the server ends your session, it stays on the device and unsaved coins are sent after you sign in again with the same account.',
        es: 'Las monedas que marcas como en posesión en una lista de faltantes se guardan en tu dispositivo, con tu cuenta, hasta que se envían: el id de la moneda, su descripción y la hora en que la marcaste. Ese registro puede quedarse un tiempo después de enviarse, para que las listas guardadas antes sigan siendo correctas. Se elimina al cerrar sesión o al borrar tu cuenta. Si el servidor cierra tu sesión, se queda en el dispositivo y las monedas pendientes se envían cuando vuelvas a iniciar sesión con la misma cuenta.',
      },
    };

    it('defines the thirteen strings with the exact EN and ES text', () => {
      expect(Object.keys(COPY)).toHaveLength(13);
      for (const [key, text] of Object.entries(COPY)) {
        expect(en[key], `en ${key}`).toBe(text.en);
        expect(es[key], `es ${key}`).toBe(text.es);
      }
    });
  });
});
