/**
 * Tests for: the exact English and Spanish copy of set sharing
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → Copy
 * Covers criteria: #27, #28
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import enBrowseSets from '@/lib/i18n/locales/en/browse-sets';
import enCommon from '@/lib/i18n/locales/en/common';
import enPrivacy from '@/lib/i18n/locales/en/privacy';
import enSets from '@/lib/i18n/locales/en/sets';
import esBrowseSets from '@/lib/i18n/locales/es/browse-sets';
import esCommon from '@/lib/i18n/locales/es/common';
import esPrivacy from '@/lib/i18n/locales/es/privacy';
import esSets from '@/lib/i18n/locales/es/sets';

type Dictionary = Record<string, string>;

const AREAS = {
  sets: { en: enSets as Dictionary, es: esSets as Dictionary },
  browseSets: { en: enBrowseSets as Dictionary, es: esBrowseSets as Dictionary },
  common: { en: enCommon as Dictionary, es: esCommon as Dictionary },
  privacy: { en: enPrivacy as Dictionary, es: esPrivacy as Dictionary },
};

const COPY: Array<[keyof typeof AREAS, string, string, string]> = [
  ['sets', 'setEditor.share', 'Share', 'Compartir'],
  ['sets', 'setEditor.shareTitle', 'Share this set', 'Compartir esta colección'],
  ['sets', 'setEditor.shareLinkLabel', 'Link to this set', 'Enlace a esta colección'],
  ['sets', 'setEditor.shareCopy', 'Copy', 'Copiar'],
  ['sets', 'setEditor.shareCopied', 'Link copied.', 'Enlace copiado.'],
  [
    'sets',
    'setEditor.shareCopyFailed',
    'Couldn’t copy the link. Select it and copy it by hand.',
    'No se pudo copiar el enlace. Selecciónalo y cópialo a mano.',
  ],
  ['sets', 'setEditor.shareProgressLabel', 'Show my progress', 'Mostrar mi progreso'],
  [
    'sets',
    'setEditor.shareProgressHint',
    'Anyone with the link will see which coins in this set you have and which are missing. You can turn this off at any time.',
    'Cualquiera con el enlace verá qué monedas de esta colección tienes y cuáles te faltan. Puedes desactivarlo cuando quieras.',
  ],
  [
    'sets',
    'setEditor.shareProgressFailedOn',
    'The change to “Show my progress” wasn’t saved. Anyone with the link can still see your progress.',
    'El cambio en «Mostrar mi progreso» no se guardó. Cualquiera con el enlace puede seguir viendo tu progreso.',
  ],
  [
    'sets',
    'setEditor.shareProgressFailedOff',
    'The change to “Show my progress” wasn’t saved. Your progress isn’t shared.',
    'El cambio en «Mostrar mi progreso» no se guardó. Tu progreso no se comparte.',
  ],
  ['browseSets', 'publicSetDetail.ownerSectionLabel', 'Owner’s progress', 'Progreso del propietario'],
  [
    'browseSets',
    'publicSetDetail.ownerHas',
    'The owner has {owned} of {total} coins ({percent}%)',
    'El propietario tiene {owned} de {total} monedas ({percent}%)',
  ],
  [
    'browseSets',
    'publicSetDetail.ownerHasOne',
    'The owner has {owned} of 1 coin ({percent}%)',
    'El propietario tiene {owned} de 1 moneda ({percent}%)',
  ],
  [
    'browseSets',
    'publicSetDetail.ownerNoCounted',
    'All coins in this set are collector only, so none of them count toward the owner’s progress.',
    'Todas las monedas de esta colección son solo para coleccionistas, así que ninguna cuenta para el progreso del propietario.',
  ],
  ['browseSets', 'publicSetDetail.ownerMissingOnly', 'Missing only', 'Solo las que faltan'],
  [
    'browseSets',
    'publicSetDetail.ownerNothingMissing',
    'The owner isn’t missing any coins in this set.',
    'Al propietario no le falta ninguna moneda de esta colección.',
  ],
  [
    'browseSets',
    'publicSetDetail.ownerMissingNotListed',
    'The coins the owner is missing aren’t in this list yet. Try again later.',
    'Las monedas que le faltan al propietario aún no están en esta lista. Inténtalo más tarde.',
  ],
  ['browseSets', 'publicSetDetail.youOwnCoin', 'You own it', 'Tú la tienes'],
  ['browseSets', 'publicSetDetail.youMissCoin', 'You don’t own it', 'Tú no la tienes'],
  ['common', 'ui.coin.ownerOwned', 'Owner has it', 'El propietario la tiene'],
  ['common', 'ui.coin.ownerMissing', 'Owner is missing it', 'Al propietario le falta'],
  [
    'common',
    'ui.coin.ownerNotCounted',
    'Owner: collector only, not counted',
    'Propietario: solo para coleccionistas, no cuenta',
  ],
  [
    'privacy',
    'privacy.sharedSetsBody',
    'Anyone can open a set you build and see its list of coins. Which of those coins you own and which are missing becomes public only if you turn on “Show my progress” for that set. You can turn it off at any time.',
    'Cualquiera puede abrir una colección que crees y ver su lista de monedas. Cuáles tienes y cuáles te faltan solo se hace público si activas «Mostrar mi progreso» en esa colección. Puedes desactivarlo cuando quieras.',
  ],
];

describe('set sharing copy', () => {
  it.each(COPY)('%s area: %s', (area, key, english, spanish) => {
    expect(AREAS[area].en[key]).toBe(english);
    expect(AREAS[area].es[key]).toBe(spanish);
  });
});
