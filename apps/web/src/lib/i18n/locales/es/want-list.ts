import type enWantList from '../en/want-list';

// Spanish dictionary, want-list area: the combined want list across all sets (`/want-list`).
// Typed against `en/want-list.ts`, so a missing or extra key fails `tsc --noEmit`. Merged by `./index.ts`.
const wantList: Record<keyof typeof enWantList, string> = {
  // header
  'wantList.title': 'Lista de faltantes',
  'wantList.subtitle': 'En tus {n} colecciones · {m} faltan · {k} por mejorar',
  'wantList.printButton': 'Imprimir',
  'wantList.downloadCsv': 'Descargar CSV',
  // sections
  'wantList.sectionMissing': 'Faltan',
  'wantList.sectionUpgrade': 'Por mejorar',
  'wantList.upgradeNote': 'Las tienes, pero por debajo del grado mínimo de las colecciones indicadas.',
  'wantList.nothingMissing': 'No falta nada.',
  'wantList.nothingWanted': 'No falta nada en tus colecciones.',
  'wantList.plain': '(sin ceca)',
  'wantList.keyLegend': '★ = fecha clave',
  'wantList.whichSets': '¿Qué colecciones?',
  // loading, error, no sets
  'wantList.loadingLabel': 'Cargando tu lista de faltantes',
  'wantList.errorTitle': 'No pudimos cargar tu lista de faltantes.',
  'wantList.errorBody': 'Revisa tu conexión e inténtalo de nuevo.',
  'wantList.retry': 'Intentar de nuevo',
  'wantList.noSets': 'Aún no tienes colecciones. Crea una para empezar tu lista de faltantes.',
  'wantList.newSetLink': 'Crear una colección',
  // link from a set's missing page
  'wantList.allSetsLink': 'Lista de faltantes de todas tus colecciones',
  // saved copies: the status line on both list pages, and the /offline page
  'wantList.savedOffline': 'Sin conexión. Guardada el {date}.',
  'wantList.savedNotRefreshed': 'No se pudo actualizar. Guardada el {date}.',
  'wantList.notSaved':
    'Esta lista no está guardada en este dispositivo. Ábrela una vez con conexión.',
  'wantList.savedListsTitle': 'Listas de faltantes guardadas',
  'wantList.savedListsIntro': 'Puedes leer estas listas sin conexión.',
  'wantList.savedListsEmpty':
    'No hay listas de faltantes guardadas en este dispositivo. Abre una con conexión para guardarla.',
  'wantList.savedOn': 'Guardada el {date}',
  // marking missing coins as owned, and the marks the server doesn't have yet
  'wantList.markCoins': 'Marcar monedas',
  'wantList.markDone': 'Listo',
  'wantList.markCoinLabel': 'Marcar {coin} como en posesión',
  'wantList.markedToast': 'Se marcó {coin} como en posesión.',
  'wantList.markFailed': 'No se pudo marcar {coin}. No se puede guardar en este dispositivo.',
  'wantList.waitingOne': '1 moneda pendiente de guardar',
  'wantList.waitingOther': '{n} monedas pendientes de guardar',
  'wantList.droppedTitle':
    'No se pudieron guardar estas monedas porque ya no están en el catálogo:',
};

export default wantList;
