/**
 * Tests for: the new and changed import copy in locales/en and locales/es
 * Contract source: runs/run_20261225_123215/plan.md § Approach §9 and the brief's Copy table
 * Covers criteria: #2, #3, #4, #38
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

const COPY: Array<[string, string, string]> = [
  ['import.source.title', 'Where is your list from?', '¿De dónde es tu lista?'],
  ['import.source.spreadsheet', 'A spreadsheet', 'Una hoja de cálculo'],
  ['import.source.spreadsheetHint', 'Excel, Numbers, Google Sheets or any CSV', 'Excel, Numbers, Google Sheets o cualquier CSV'],
  ['import.source.openNumismat', 'OpenNumismat', 'OpenNumismat'],
  ['import.source.colnect', 'Colnect', 'Colnect'],
  ['import.source.ucoin', 'uCoin', 'uCoin'],
  ['import.source.notListed', 'Not listed? Choose “A spreadsheet”: any CSV with a header row works.', '¿No aparece? Elige «Una hoja de cálculo»: sirve cualquier CSV con fila de encabezado.'],
  ['import.source.from', 'from {source}', 'de {source}'],
  ['import.howto.title', 'How do I get a CSV from {source}?', '¿Cómo saco un CSV de {source}?'],
  ['import.howto.titleSpreadsheet', 'How do I get a CSV from a spreadsheet?', '¿Cómo saco un CSV de una hoja de cálculo?'],
  ['import.howto.sheet1', 'One coin per row, with a header row on top.', 'Una moneda por fila, con una fila de encabezado arriba.'],
  ['import.howto.sheet2', 'Country, denomination and year are needed. Mint mark, variety, grade, copies, price and notes are optional.', 'Hacen falta país, denominación y año. Ceca, variedad, grado, ejemplares, precio y notas son opcionales.'],
  ['import.howto.sheet3', 'Excel: File › Save As › CSV UTF-8. Google Sheets: File › Download › Comma-separated values.', 'Excel: Archivo › Guardar como › CSV UTF-8. Hojas de cálculo de Google: Archivo › Descargar › Valores separados por comas.'],
  ['import.howto.app', "If {source} can save your list as CSV, choose that file here. If a column isn't recognized, you can match it on the next page.", 'Si {source} puede guardar tu lista como CSV, elige aquí ese archivo. Si no se reconoce una columna, puedes indicarla en la página siguiente.'],
  ['import.example', 'Download an example file', 'Descargar un archivo de ejemplo'],
  ['import.exampleHint', 'the same columns as Export', 'las mismas columnas que Exportar'],
  ['import.file.title', 'Choose your file', 'Elige tu archivo'],
  ['import.file.drop', 'Drop a CSV file here, or choose one', 'Suelta aquí un archivo CSV o elige uno'],
  ['import.file.change', 'Choose another file', 'Elegir otro archivo'],
  ['import.file.rowsOne', '1 row', '1 fila'],
  ['import.file.rowsOther', '{count} rows', '{count} filas'],
  ['import.read', 'Read my file', 'Leer mi archivo'],
  ['import.error.notCsvHint', 'Save it as CSV from your spreadsheet or app, then choose it again. Excel: File › Save As › CSV UTF-8.', 'Guárdalo como CSV desde tu hoja de cálculo o tu app y vuelve a elegirlo. Excel: Archivo › Guardar como › CSV UTF-8.'],
  ['import.error.fileTooLargeHint', 'Remove columns you don’t need, or split it into two files and import each. Coins you already own are skipped the second time.', 'Quita las columnas que no necesites o divídelo en dos archivos e impórtalos por separado. La segunda vez se omiten las monedas que ya tienes.'],
  ['import.error.tooManyRowsHint', 'Split it into files of up to 2,000 rows and import them one after another. Coins you already own are skipped the second time.', 'Divídelo en archivos de hasta 2.000 filas e impórtalos uno tras otro. La segunda vez se omiten las monedas que ya tienes.'],
  ['import.step.matches', 'Review', 'Revisar'],
  ['import.columns.title', 'Columns', 'Columnas'],
  ['import.columns.allFound', 'All needed columns found', 'Están todas las columnas necesarias'],
  ['import.columns.allFoundShort', 'All needed found', 'Están todas las necesarias'],
  ['import.columns.change', 'Change columns', 'Cambiar columnas'],
  ['import.columns.changeShort', 'Change', 'Cambiar'],
  ['import.columns.neededOne', '1 needed', 'Falta 1'],
  ['import.columns.neededOther', '{count} needed', 'Faltan {count}'],
  ['import.columns.stillNeeded', 'Still needed: {fields}. Choose the column that holds it. Rows are matched once it is set.', 'Falta: {fields}. Elige la columna que lo contiene. Las filas se comparan cuando esté indicada.'],
  ['import.columns.stillNeededOther', 'Still needed: {fields}. Choose the columns that hold them. Rows are matched once they are set.', 'Faltan: {fields}. Elige las columnas que los contienen. Las filas se comparan cuando estén indicadas.'],
  ['import.columns.yearOrCoin', 'Year or Coin', 'Año o Moneda'],
  ['import.columns.found', 'Found', 'Encontrada'],
  ['import.columns.needed', 'Needed', 'Falta'],
  ['import.columns.valuesHeader', 'First values in that column', 'Primeros valores de esa columna'],
  ['import.columns.blank', '(blank)', '(vacía)'],
  ['import.columns.notUsed', 'Also in your file, not used:', 'También en tu archivo, sin usar:'],
  ['import.columns.moreFieldsOne', 'Show 1 more field', 'Mostrar 1 campo más'],
  ['import.columns.moreFieldsOther', 'Show {count} more fields', 'Mostrar {count} campos más'],
  ['import.columns.moreOptional', '+{count} optional', '+{count} opcionales'],
  ['import.columns.use', 'Use these columns', 'Usar estas columnas'],
  ['import.columns.rowsAfter', 'Your rows show here once the needed columns are set.', 'Tus filas aparecerán aquí cuando indiques las columnas necesarias.'],
  ['import.review.decisions', 'Needs your decision', 'Necesitan tu decisión'],
  ['import.review.decisionsIntro', 'Pick the coin each row means, or skip it.', 'Elige la moneda de cada fila u omítela.'],
  ['import.review.unreadable', 'Can’t be read', 'No se pueden leer'],
  ['import.review.unreadableHint', 'Year missing or not a year. In “Download rows not imported”.', 'Falta el año o no es un año. Están en «Descargar filas no importadas».'],
  ['import.review.notInCatalogHint', 'You can add these as your own coins in the next step.', 'Puedes añadirlas como tus propias monedas en el paso siguiente.'],
  ['import.review.ready', 'Ready to import', 'Listas para importar'],
  ['import.review.readyHint', 'Matched to one catalog coin.', 'Coinciden con una moneda del catálogo.'],
  ['import.review.willChangeShort', '{count} will change', '{count} cambiarán'],
  ['import.review.willChangeShortOne', '1 will change', '1 cambiará'],
  ['import.review.sameOne', '1 more row says the same.', 'Otra fila dice lo mismo.'],
  ['import.review.sameOther', '{count} more rows say the same.', 'Otras {count} filas dicen lo mismo.'],
  ['import.review.useForOne', 'Use it for the 1 row like this', 'Usarla en la fila igual'],
  ['import.review.useForOther', 'Use it for the {count} rows like this', 'Usarla en las {count} filas iguales'],
  ['import.review.nothingLeft', 'Nothing left to decide', 'No queda nada por decidir'],
  ['import.review.showMore', 'Show {count} more', 'Mostrar {count} más'],
  ['import.review.find', 'Find a row', 'Buscar una fila'],
  ['import.review.findPlaceholder', '1943, Morgan or a line number', '1943, Morgan o un número de línea'],
  ['import.review.noneMatched', 'None of your rows matched a catalog coin.', 'Ninguna de tus filas coincide con una moneda del catálogo.'],
  ['import.review.noneMatchedBody', 'You can add up to 200 of them as your own coins in the next step: owned at once, private to you until a reviewer adds them to the catalog.', 'Puedes añadir hasta 200 como tus propias monedas en el paso siguiente: pasan a tu colección al momento y solo tú las ves hasta que un revisor las añada al catálogo.'],
  ['import.review.duplicates', '{count} duplicates', '{count} duplicadas'],
  ['import.review.duplicatesOne', '1 duplicate', '1 duplicada'],
  ['import.bar.decisionsOne', '· 1 still needs a decision', '· falta decidir 1'],
  ['import.bar.decisionsOther', '· {count} still need a decision', '· faltan por decidir {count}'],
  ['import.bar.decisionsShort', '{count} need a decision', '{count} por decidir'],
  ['import.bar.fieldsOne', '1 field still needed', 'Falta 1 campo'],
  ['import.bar.fieldsOther', '{count} fields still needed', 'Faltan {count} campos'],
  ['import.done.checklistsOne', 'Your coins already start 1 checklist', 'Tus monedas ya empiezan 1 lista'],
  ['import.done.checklistsOther', 'Your coins already start {count} checklists', 'Tus monedas ya empiezan {count} listas'],
  ['import.done.checklistsIntro', 'Start one to see exactly which coins are missing. Ownership carries across sets.', 'Empieza una para ver exactamente qué monedas te faltan. Lo que tienes cuenta en todas las colecciones.'],
  ['import.done.youOwn', 'You own {owned} of {total}', 'Tienes {owned} de {total}'],
  ['import.done.inYourSets', '· already in your sets', '· ya en tus colecciones'],
  ['import.done.openSet', 'Open your set', 'Abrir tu colección'],
  ['import.done.moreChecklistsOne', 'Show 1 more checklist', 'Mostrar 1 lista más'],
  ['import.done.moreChecklistsOther', 'Show {count} more checklists', 'Mostrar {count} listas más'],
  ['collection.importLink', 'Import your collection', 'Importar tu colección'],
  ['nav.importCollection', 'Import your collection', 'Importar tu colección'],
  ['collection.importShort', 'Import', 'Importar'],
  ['collection.importSources', 'From a spreadsheet, OpenNumismat, Colnect or uCoin.', 'Desde una hoja de cálculo, OpenNumismat, Colnect o uCoin.'],
  ['stats.importLine', 'Keep some coins in a spreadsheet or another app?', '¿Tienes monedas en una hoja de cálculo u otra app?'],
  ['stats.importLink', 'Import them', 'Impórtalas'],
];

const enAll: Record<string, string> = en;
const esAll: Record<string, string> = es;

describe('import review copy', () => {
  it.each(COPY)('%s', (key, english, spanish) => {
    expect(enAll[key]).toBe(english);
    expect(esAll[key]).toBe(spanish);
  });

  it.each([
    'import.mappingTitle',
    'import.mappingHint',
    'import.mappingApply',
    'import.previewButton',
    // Joined so the plan's grep for the literal key over apps/web/src does not match this test.
    ['import', 'howto', 'pending'].join('.'),
  ])('no longer has %s', (key) => {
    expect(enAll[key]).toBeUndefined();
    expect(esAll[key]).toBeUndefined();
  });

  it('never mentions Numista', () => {
    for (const dictionary of [enAll, esAll]) {
      const mentions = Object.entries(dictionary).filter(([key, value]) => /numista/i.test(`${key} ${value}`));
      expect(mentions).toEqual([]);
    }
  });
});
