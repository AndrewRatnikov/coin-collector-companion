/**
 * Tests for: the EN and ES dictionaries' wording
 * Contract source: runs/run_20270101_144731/plan.md § Approach §5 (exact values), § Approach §8
 * Covers criteria: #8, #15, #16, #17, #18, #19 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

const english: Record<string, string> = en;
const spanish: Record<string, string> = es;

function offenders(dictionary: Record<string, string>, pattern: RegExp): string[] {
  return Object.entries(dictionary)
    .filter(([, value]) => pattern.test(value))
    .map(([key, value]) => `${key}: ${value}`);
}

describe('no old words are left in visible text', () => {
  it.each([/canonical/i, /\bclon/i, /gap view/i, /public sets?\b/i])('English: %s', (pattern) => {
    expect(offenders(english, pattern)).toEqual([]);
  });

  it.each([/can[oó]nic/i, /clon/i, /colecci(ón|ones) p[uú]blicas?/i, /vista de vac[ií]os/i])(
    'Spanish: %s',
    (pattern) => {
      expect(offenders(spanish, pattern)).toEqual([]);
    },
  );
});

const ENGLISH: Array<[string, string]> = [
  ['nav.canonicalSets', 'Checklists'],
  ['nav.publicSets', "Collectors' sets"],
  ['canonicalSets.title', 'Checklists'],
  ['canonicalSets.errorLoading', 'Something went wrong loading checklists. Please try again.'],
  ['canonicalSets.emptyMessage', 'No checklists yet.'],
  ['canonicalSetDetail.errorLoading', 'Something went wrong loading this checklist. Please try again.'],
  ['canonicalSetDetail.cloneCta', 'Start this checklist'],
  ['canonicalSetDetail.cloneCtaWithOwned', 'Start this checklist · {owned} of {total} already owned'],
  ['canonicalSetDetail.signupCta', 'Start this checklist, free'],
  ['canonicalSetDetail.eyebrow', 'Checklist'],
  ['publicSets.title', "Collectors' sets"],
  ['publicSets.errorLoading', "Something went wrong loading collectors' sets. Please try again."],
  ['publicSets.emptyMessage', "No collectors' sets yet."],
  ['publicSets.searchLabel', "Search collectors' sets"],
  ['publicSets.searchPlaceholder', "Search collectors' sets by name"],
  ['publicSets.filterCollector', 'Copied from a collector’s set'],
  ['publicSets.noMatchBody', "Try fewer words, or look in all {n} collectors' sets."],
  ['publicSets.noGroupTitle', "No collectors' sets in this group"],
  ['publicSetDetail.cloneCta', 'Start this set'],
  ['publicSetDetail.signupCta', 'Start this set, free'],
  ['setProgress.cloneCtaWithOwned', 'Start this set · {owned} of {total} already owned'],
  ['setEditor.breadcrumbPublicSets', "Collectors' sets"],
  ['setPage.breadcrumbPublicSets', "‹ Collectors' sets"],
  ['coinDetail.signupCta', 'Add to my collection, free'],
  ['login.signupLink', 'New here? Create an account'],
  ['signup.logInLink', 'Already have an account? Log in'],
  ['signup.passwordHint', 'At least 8 characters'],
  ['signup.passwordTooShort', 'Use at least 8 characters.'],
  ['glossary.term.canonicalSet', 'Checklist'],
  ['glossary.term.cloningASet', 'Copying a set'],
  ['glossary.term.gapView', "What's missing"],
  ['glossary.term.publicSet', "Collector's set"],
  [
    'glossary.definition.canonicalSet',
    'A curated list of coins (e.g. "Lincoln Wheat Cents") that anyone can start as a set of their own.',
  ],
  [
    'glossary.definition.cloningASet',
    "Starting a new set of your own from another set's coin list, either a checklist or another collector's set. Ownership isn't copied — only the list of coins.",
  ],
  [
    'glossary.definition.completionPercentage',
    "The share of a set's coins you currently own, shown as a rounded percentage on the set's page.",
  ],
  [
    'glossary.definition.publicSet',
    "A set another collector has built. Every set in this app can be seen and copied by other users; there's no private-set option yet.",
  ],
  [
    'glossary.definition.userSet',
    "A set you've built yourself, whether from scratch, by filtering the catalog, or by copying a checklist or a collector's set.",
  ],
];

const SPANISH: Array<[string, string]> = [
  ['nav.canonicalSets', 'Listas de control'],
  ['nav.publicSets', 'Colecciones de coleccionistas'],
  ['canonicalSets.title', 'Listas de control'],
  ['canonicalSets.errorLoading', 'Algo salió mal al cargar las listas de control. Inténtalo de nuevo.'],
  ['canonicalSets.emptyMessage', 'Todavía no hay listas de control.'],
  ['canonicalSets.countOne', '1 lista'],
  ['canonicalSets.countMany', '{n} listas'],
  ['canonicalSets.searchLabel', 'Buscar listas'],
  ['canonicalSets.searchPlaceholder', 'Buscar listas, p. ej. Morgan'],
  ['canonicalSets.noMatchTitle', 'Ninguna lista coincide con “{query}”'],
  ['canonicalSets.noMatchBody', 'Prueba con menos palabras o busca entre las {n} listas.'],
  ['canonicalSets.noGroupTitle', 'No hay listas de este tamaño'],
  ['canonicalSets.noGroupShowAll', 'Ver todas las listas'],
  ['canonicalSetDetail.errorLoading', 'Algo salió mal al cargar esta lista. Inténtalo de nuevo.'],
  ['canonicalSetDetail.cloneCta', 'Empezar esta lista'],
  ['canonicalSetDetail.cloneCtaWithOwned', 'Empezar esta lista · {owned} de {total} ya conseguidas'],
  ['canonicalSetDetail.signupCta', 'Empezar esta lista, gratis'],
  ['canonicalSetDetail.eyebrow', 'Lista de control'],
  ['publicSets.title', 'Colecciones de coleccionistas'],
  ['publicSets.errorLoading', 'Algo salió mal al cargar las colecciones de coleccionistas. Inténtalo de nuevo.'],
  ['publicSets.emptyMessage', 'Todavía no hay colecciones de coleccionistas.'],
  ['publicSets.searchLabel', 'Buscar colecciones de coleccionistas'],
  ['publicSets.searchPlaceholder', 'Buscar colecciones de coleccionistas por nombre'],
  ['publicSets.filterChecklist', 'Basadas en una lista'],
  ['publicSets.filterCollector', 'Copiadas de la colección de un coleccionista'],
  ['publicSets.noMatchBody', 'Prueba con menos palabras o busca entre las {n} colecciones de coleccionistas.'],
  ['publicSets.noGroupTitle', 'No hay colecciones de coleccionistas en este grupo'],
  ['publicSetDetail.cloneCta', 'Empezar esta colección'],
  ['publicSetDetail.signupCta', 'Empezar esta colección, gratis'],
  ['setEditor.breadcrumbPublicSets', 'Colecciones de coleccionistas'],
  ['setPage.breadcrumbPublicSets', '‹ Colecciones de coleccionistas'],
  ['coinDetail.signupCta', 'Añadir a mi colección, gratis'],
  ['login.signupLink', '¿Primera vez aquí? Crea una cuenta'],
  ['signup.logInLink', '¿Ya tienes una cuenta? Inicia sesión'],
  ['signup.passwordHint', 'Al menos 8 caracteres'],
  ['signup.passwordTooShort', 'Usa al menos 8 caracteres.'],
  ['glossary.term.canonicalSet', 'Lista de control'],
  ['glossary.term.cloningASet', 'Copiar una colección'],
  ['glossary.term.gapView', 'Lo que falta'],
  ['glossary.term.publicSet', 'Colección de coleccionista'],
];

describe('new and renamed values', () => {
  it.each(ENGLISH)('en %s', (key, value) => {
    expect(english[key]).toBe(value);
  });

  it.each(SPANISH)('es %s', (key, value) => {
    expect(spanish[key]).toBe(value);
  });
});

describe('removed keys', () => {
  it.each([
    'coinDetail.loginPrompt',
    'landing.coverageLincolnTitle',
    'landing.coverageLincolnBody',
    'landing.coverageLincolnMeta',
  ])('%s is gone from both dictionaries', (key) => {
    expect(Object.keys(english)).not.toContain(key);
    expect(Object.keys(spanish)).not.toContain(key);
  });
});

describe('run_20270101_192626: Print and sample copy', () => {
  it.each([
    ['canonicalSetDetail.printButton', 'Print', 'Imprimir'],
    ['publicSetDetail.printButton', 'Print', 'Imprimir'],
    [
      'landing.photoNote',
      'Photos are examples of the design, not of each coin.',
      'Las fotos son ejemplos del diseño, no de cada moneda.',
    ],
  ])('%s', (key, en, es) => {
    expect(english[key]).toBe(en);
    expect(spanish[key]).toBe(es);
  });

  it.each(['landing.autoNote', 'landing.tapNote'])('%s is gone from both dictionaries', (key) => {
    expect(Object.keys(english)).not.toContain(key);
    expect(Object.keys(spanish)).not.toContain(key);
  });
});

describe('privacy page', () => {
  it('lists pressing a sign-up button and printing a checklist among the counted actions, with the rest unchanged', () => {
    expect(english['privacy.analyticsBody']).toBe(
      'PostHog counts visits and a few actions (signing up, pressing a sign-up button on a checklist, set or coin page, creating or copying a set, marking coins owned, printing or downloading a want list, printing a checklist or a collector’s set, catalog searches that find nothing, and sending a data report, with its category only, and opening your stats page, with none of its numbers). For a catalog search that finds nothing it receives only the filters and the search text, shortened to 40 characters. It sets no cookies, stores nothing in your browser, and never receives your email, account id or set names.',
    );
    expect(spanish['privacy.analyticsBody']).toBe(
      'PostHog cuenta visitas y algunas acciones (registrarse, pulsar un botón de registro en una lista, una colección o una moneda, crear o copiar una colección, marcar monedas como tuyas, imprimir o descargar una lista de búsqueda, imprimir una lista o una colección, búsquedas en el catálogo sin resultados, y el envío de un informe de datos, solo con su categoría, y abrir tu página de estadísticas, sin ninguno de sus números). De una búsqueda en el catálogo sin resultados solo recibe los filtros y el texto buscado, recortado a 40 caracteres. No usa cookies, no guarda nada en tu navegador y nunca recibe tu email, el id de tu cuenta ni los nombres de tus colecciones.',
    );
  });
});
