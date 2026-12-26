/**
 * Tests for: the exact English and Spanish copy of the circulation switch
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract, Copy table
 * Covers criteria: #31
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

const COPY = [
  ['ui.coin.collectorOnly', 'Collector only', 'Solo para coleccionistas'],
  [
    'coinDetail.collectorOnly',
    'Collector only. Sold to collectors, not issued for circulation.',
    'Solo para coleccionistas. Se vendió a coleccionistas, no se emitió para circular.',
  ],
  [
    'coinDetail.ownedNoteCollectorOnly',
    'Counted as owned in every set that includes it, except sets that count circulation coins only.',
    'Cuenta como poseída en todas las colecciones que la incluyen, excepto en las que solo cuentan monedas de circulación.',
  ],
  [
    'coinDetail.notOwnedNoteCollectorOnly',
    'Mark it owned and every set that includes it updates, except sets that count circulation coins only.',
    'Márcala como poseída y se actualizarán todas las colecciones que la incluyen, excepto las que solo cuentan monedas de circulación.',
  ],
  // The notes for every other coin stay as they were.
  [
    'coinDetail.ownedNote',
    'Counted as owned in every set that includes it.',
    'Cuenta como poseída en todas las colecciones que la incluyen.',
  ],
  [
    'coinDetail.notOwnedNote',
    'Mark it owned and every set that includes it updates.',
    'Márcala como poseída y se actualizarán todas las colecciones que la incluyen.',
  ],
  ['setEditor.circulationOnlyLabel', 'Circulation coins only', 'Solo monedas de circulación'],
  [
    'setEditor.circulationOnlyHint',
    'Coins sold only to collectors stay in the set but don’t count.',
    'Las monedas vendidas solo a coleccionistas siguen en la colección, pero no cuentan.',
  ],
  [
    'setEditor.circulationOnlyOn',
    'Only circulation coins count in this set now.',
    'Ahora solo cuentan las monedas de circulación en esta colección.',
  ],
  ['setEditor.circulationOnlyOff', 'All coins count in this set now.', 'Ahora cuentan todas las monedas de esta colección.'],
  [
    'setEditor.circulationOnlySaveFailed',
    'Couldn’t save “Circulation coins only”. It was changed back.',
    'No se pudo guardar «Solo monedas de circulación». Se ha restaurado el valor anterior.',
  ],
  ['setProgress.notCountedOne', '1 collector-only coin isn’t counted', '1 moneda solo para coleccionistas no cuenta'],
  [
    'setProgress.notCountedOther',
    '{n} collector-only coins aren’t counted',
    '{n} monedas solo para coleccionistas no cuentan',
  ],
  [
    'setProgress.noCounted',
    'All coins in this set are collector only, so none of them count.',
    'Todas las monedas de esta colección son solo para coleccionistas, así que ninguna cuenta.',
  ],
  [
    'dashboard.tileClosestNoCounted',
    'No coins count in your sets while “Circulation coins only” is on',
    'Ninguna moneda cuenta en tus colecciones mientras «Solo monedas de circulación» está activado',
  ],
] as const;

describe('circulation switch copy', () => {
  it.each(COPY)('%s', (key, english, spanish) => {
    expect((en as Record<string, string>)[key]).toBe(english);
    expect((es as Record<string, string>)[key]).toBe(spanish);
  });
});
