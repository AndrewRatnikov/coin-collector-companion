/**
 * Tests for: QuickAddSheet (open, tabs, focus, close, fresh start) and the quickAdd copy
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → Component: QuickAddSheet; § Approach §11
 * Covers criteria: #5, #29, #33
 *
 * CONTRACT_GAP: none. jsdom has no matchMedia, so the sheet renders its bottom side here.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuickAddSheet } from '@/components/quick-add/quick-add-sheet';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';
import { getQuickAddTypes, searchQuickAdd } from '@/lib/quick-add-api';

vi.mock('@/lib/quick-add-api', () => ({
  searchQuickAdd: vi.fn(),
  getQuickAddTypes: vi.fn(),
  getQuickAddTypeCoins: vi.fn(),
  addCopies: vi.fn(),
  undoAddition: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-sets-api')>()),
  getUserSets: vi.fn(() => Promise.resolve([])),
}));

const onClose = vi.fn<() => void>();

function renderSheet() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <QuickAddSheet onClose={onClose} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  onClose.mockClear();
  vi.mocked(getQuickAddTypes).mockReset();
  vi.mocked(getQuickAddTypes).mockResolvedValue({ recent: [], types: [] });
  vi.mocked(searchQuickAdd).mockReset();
  vi.mocked(searchQuickAdd).mockResolvedValue({ total: 0, items: [], year: null, sameYear: [] });
});

describe('QuickAddSheet', () => {
  it('is titled Quick add and opens on "One coin" with the search focused', async () => {
    renderSheet();

    expect(screen.getByTestId('quick-add-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('quick-add-title')).toHaveTextContent('Quick add');
    expect(screen.getByTestId('quick-add-tab-one')).toHaveTextContent('One coin');
    expect(screen.getByTestId('quick-add-tab-roll')).toHaveTextContent('A roll or pile');
    expect(screen.getByTestId('quick-add-tab-one')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('quick-add-tab-roll')).toHaveAttribute('aria-selected', 'false');
    await waitFor(() => {
      expect(screen.getByTestId('quick-add-search')).toHaveFocus();
    });
  });

  it('switches to the roll tab without asking when nothing was entered', async () => {
    const user = userEvent.setup();
    renderSheet();

    await user.click(screen.getByTestId('quick-add-tab-roll'));

    expect(screen.getByTestId('quick-add-tab-roll')).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('quick-add-search')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-discard-panel')).not.toBeInTheDocument();
  });

  it.each(['quick-add-done', 'sheet-close', 'sheet-overlay'])('closes with %s', async (testId) => {
    const user = userEvent.setup();
    renderSheet();

    await user.click(screen.getByTestId(testId));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes with Escape', () => {
    renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts fresh each time it is mounted', async () => {
    const user = userEvent.setup();
    const first = renderSheet();
    await user.type(screen.getByTestId('quick-add-search'), 'morgan');
    first.unmount();

    renderSheet();

    expect(screen.getByTestId('quick-add-search')).toHaveValue('');
    expect(screen.getByTestId('quick-add-footer-count')).toHaveTextContent('Each coin is saved as you add it.');
  });
});

const COPY: Record<string, [string, string]> = {
  'quickAdd.title': ['Quick add', 'Añadir rápido'],
  'quickAdd.tabOne': ['One coin', 'Una moneda'],
  'quickAdd.tabRoll': ['A roll or pile', 'Un rollo o montón'],
  'quickAdd.searchLabel': ['Find a coin', 'Buscar una moneda'],
  'quickAdd.searchPlaceholder': ['Try 1921 D or morgan 1921', 'Prueba 1921 D o morgan 1921'],
  'quickAdd.typeLabel': ['Find a coin type', 'Buscar un tipo de moneda'],
  'quickAdd.typePlaceholder': ['Coin type, e.g. Lincoln', 'Tipo de moneda, p. ej. Lincoln'],
  'quickAdd.recentTypes': ['Recent coin types', 'Tipos de moneda recientes'],
  'quickAdd.recentSets': ['Recent sets', 'Colecciones recientes'],
  'quickAdd.popularTypes': ['Popular coin types', 'Tipos de moneda populares'],
  'quickAdd.allTypes': ['All coin types', 'Todos los tipos de moneda'],
  'quickAdd.hintTitle': ['Type what is on the coin', 'Escribe lo que pone en la moneda'],
  'quickAdd.hintBody': [
    'A year, a mint mark or a name, in any order.',
    'Un año, una ceca o un nombre, en cualquier orden.',
  ],
  'quickAdd.ownedOf': ['{owned} of {total} owned', '{owned} de {total} en posesión'],
  'quickAdd.missingOne': ['1 missing', 'Falta 1'],
  'quickAdd.missing': ['{n} missing', 'Faltan {n}'],
  'quickAdd.missingHint': ['Add the ones you have.', 'Añade las que tengas.'],
  'quickAdd.nothingMissing': ['Nothing missing. This set is complete.', 'No falta nada. Esta colección está completa.'],
  'quickAdd.bestMatch': ['Best match', 'Mejor resultado'],
  'quickAdd.moreFrom': ['More from {year}', 'Más de {year}'],
  'quickAdd.otherFrom': ['Other coins from {year}', 'Otras monedas de {year}'],
  'quickAdd.coinsOne': ['1 coin', '1 moneda'],
  'quickAdd.coins': ['{n} coins', '{n} monedas'],
  'quickAdd.narrow': [
    'Showing 20 of {n}. Add a year to narrow it down.',
    'Mostrando 20 de {n}. Añade un año para acotar.',
  ],
  'quickAdd.noMintMark': ['no mint mark', 'sin ceca'],
  'quickAdd.add': ['Add', 'Añadir'],
  'quickAdd.addLabel': ['Add {coin}', 'Añadir {coin}'],
  'quickAdd.plusOneLabel': ['Add another copy of {coin}', 'Añadir otro ejemplar de {coin}'],
  'quickAdd.added': ['✓ Added', '✓ Añadida'],
  'quickAdd.owned': ['✓ Owned', '✓ En posesión'],
  'quickAdd.rowFailed': ['Couldn’t save this coin', 'No se pudo guardar esta moneda'],
  'quickAdd.footerEmpty': ['Each coin is saved as you add it.', 'Cada moneda se guarda al añadirla.'],
  'quickAdd.footerOne': ['1 coin added.', '1 moneda añadida.'],
  'quickAdd.footer': ['{n} coins added.', '{n} monedas añadidas.'],
  'quickAdd.footerSaved': ['Saved as you go.', 'Se guarda al momento.'],
  'quickAdd.done': ['Done', 'Listo'],
  'quickAdd.noMatch': ['No coin matches “{q}”', 'Ninguna moneda coincide con «{q}»'],
  'quickAdd.noMatchBody': [
    'Check the mint mark, or add the coin to the catalog yourself.',
    'Revisa la ceca o añade tú la moneda al catálogo.',
  ],
  'quickAdd.noTypeMatch': ['No coin type matches “{q}”', 'Ningún tipo de moneda coincide con «{q}»'],
  'quickAdd.loadFailed': ['Couldn’t load this.', 'No se pudo cargar.'],
  'quickAdd.undoBody': [
    'The details you saved for this coin are deleted too.',
    'También se borran los detalles que guardaste para esta moneda.',
  ],
  'quickAdd.detailsHint': [
    'Already saved to your collection. Everything here is optional.',
    'Ya está guardada en tu colección. Todo esto es opcional.',
  ],
  'quickAdd.saveDetails': ['Save details', 'Guardar detalles'],
  'quickAdd.rollHintDate': [
    'Tap a date once for each coin in your pile.',
    'Toca una fecha una vez por cada moneda del montón.',
  ],
  'quickAdd.rollHintDesign': [
    'Tap a design once for each coin in your pile.',
    'Toca un diseño una vez por cada moneda del montón.',
  ],
  'quickAdd.changeType': ['Change coin type', 'Cambiar tipo de moneda'],
  'quickAdd.goToYear': ['Go to year', 'Ir al año'],
  'quickAdd.colYear': ['Year', 'Año'],
  'quickAdd.colDesign': ['Design', 'Diseño'],
  'quickAdd.colNoMark': ['No mark', 'Sin ceca'],
  'quickAdd.have': ['have {n}', 'tienes {n}'],
  'quickAdd.willHave': ['You have {n}, will have {m}', 'Tienes {n}, tendrás {m}'],
  'quickAdd.newToYou': ['New to you', 'Nueva para ti'],
  'quickAdd.save': ['Save', 'Guardar'],
  'quickAdd.saveOne': ['Save 1 coin', 'Guardar 1 moneda'],
  'quickAdd.saveMany': ['Save {n} coins', 'Guardar {n} monedas'],
  'quickAdd.saving': ['Saving…', 'Guardando…'],
  'quickAdd.rollFailed': [
    'Couldn’t save. Your numbers are still here. Check your connection and try again.',
    'No se pudo guardar. Tus cantidades siguen aquí. Revisa tu conexión e inténtalo de nuevo.',
  ],
  'quickAdd.savedOne': ['1 coin added', '1 moneda añadida'],
  'quickAdd.saved': ['{n} coins added', '{n} monedas añadidas'],
  'quickAdd.savedDates': ['{type} · {n} dates, {m} new to you', '{type} · {n} fechas, {m} nuevas para ti'],
  'quickAdd.savedDesigns': ['{type} · {n} designs, {m} new to you', '{type} · {n} diseños, {m} nuevos para ti'],
  'quickAdd.another': ['Add another roll', 'Añadir otro rollo'],
  'quickAdd.discardOne': ['Discard 1 coin?', '¿Descartar 1 moneda?'],
  'quickAdd.discard': ['Discard {n} coins?', '¿Descartar {n} monedas?'],
  'quickAdd.discardBody': ['You haven’t saved this roll yet.', 'Aún no has guardado este rollo.'],
  'quickAdd.savedDatesOne': ['{type} · 1 date, {m} new to you', '{type} · 1 fecha, {m} nuevas para ti'],
  'quickAdd.savedDesignsOne': ['{type} · 1 design, {m} new to you', '{type} · 1 diseño, {m} nuevos para ti'],
  'quickAdd.capReached': [
    'Nothing was saved: a coin would go past 9,999 copies. The numbers were lowered to what fits.',
    'No se guardó nada: una moneda pasaría de 9.999 ejemplares. Hemos bajado las cantidades a lo que cabe.',
  ],
  'quickAdd.undoFailed': ['Couldn’t undo. Try again.', 'No se pudo deshacer. Inténtalo de nuevo.'],
  'quickAdd.cellLabel': [
    '{coin}: {n} in this roll, you have {have}',
    '{coin}: {n} en este rollo, tienes {have}',
  ],
  'quickAdd.minusLabel': ['Remove one {coin}', 'Quitar una: {coin}'],
  'quickAdd.plusLabel': ['Add one {coin}', 'Añadir una: {coin}'],
  'quickAdd.countLabel': ['Number of {coin} in this roll', 'Cantidad de {coin} en este rollo'],
  'setPage.toastOwned': ['{coin} owned', '{coin} en posesión'],
  'setPage.toastUnowned': ['{coin} marked as missing', '{coin} marcada como faltante'],
};

describe('quickAdd copy', () => {
  const english: Record<string, string> = en;
  const spanish: Record<string, string> = es;

  it.each(Object.entries(COPY))('%s has the listed English and Spanish text', (key, [enText, esText]) => {
    expect(english[key]).toBe(enText);
    expect(spanish[key]).toBe(esText);
  });

  it('never names the feature "Add coins"', () => {
    for (const key of Object.keys(english).filter((k) => k.startsWith('quickAdd.'))) {
      expect(english[key]).not.toContain('Add coins');
      expect(spanish[key]).not.toContain('Añadir monedas');
    }
  });
});
