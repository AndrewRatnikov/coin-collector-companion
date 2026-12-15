import type enReports from '../en/reports';

// Spanish dictionary, reports area: the "Report a data issue" drawer and links on a coin page,
// My submissions › Reports, and Admin › Reports.
// Typed against `en/reports.ts`, so a missing or extra key fails `tsc --noEmit`. Merged by `./index.ts`.
const reports: Record<keyof typeof enReports, string> = {
  // coin page links
  'report.link': 'Informar de un error en los datos',
  'report.photoLink': 'Informar de un error en la foto',
  // the drawer: title, question and the category rows
  'report.title': 'Informar de un error en los datos',
  'report.question': '¿Qué parece incorrecto?',
  'report.category.photo': 'Foto equivocada o cara equivocada',
  'report.category.photo_licence': 'Licencia o atribución de la foto',
  'report.category.mintage': 'Tirada',
  'report.category.key_date': 'Marca de fecha clave',
  'report.category.year': 'Año',
  'report.category.mint_mark': 'Marca de ceca o variedad',
  'report.category.specs': 'Especificaciones',
  'report.category.specsLong': 'Especificaciones (diámetro, peso, grosor, material)',
  'report.category.duplicate': 'Duplicado de otra moneda',
  'report.category.other': 'Otra cosa',
  // current values next to each category
  'report.now': 'ahora {value}',
  'report.notRecorded': 'sin registrar',
  'report.none': 'ninguna',
  'report.yes': 'Sí',
  'report.no': 'No',
  'report.alreadyReported': '(ya informado)',
  // value fields, source and note
  'report.field.mintage': 'Tirada correcta (opcional)',
  'report.field.year': 'Año correcto (opcional)',
  'report.field.keyDate': '¿Debería ser fecha clave? (opcional)',
  'report.field.mintMark': 'Marca de ceca o variedad correcta (opcional)',
  'report.field.specs': 'Valores correctos (opcional)',
  'report.field.specsPlaceholder': 'por ejemplo 19,00 mm, 3,11 g',
  'report.field.duplicate': 'Enlace a la otra moneda (opcional)',
  'report.source': 'Enlace a la fuente (opcional)',
  'report.note': '¿Algo más que debamos saber? (opcional)',
  'report.counter': '{n} / {max}',
  // footer
  'report.private': 'Solo tú y los editores del catálogo veis esto.',
  'report.notInstant': 'Un informe no cambia la moneda al momento: primero lo revisa un editor.',
  'report.send': 'Enviar informe',
  'report.sending': 'Enviando…',
  'report.tryAgain': 'Intentar de nuevo',
  // validation and send errors
  'report.errorCategory': 'Elige qué parece incorrecto.',
  'report.errorMintage': 'Escribe un número entero, por ejemplo 484.000.',
  'report.errorYear': 'Escribe un año entre 1700 y {max}.',
  'report.errorTextTooLong': 'Acórtalo a {max} caracteres.',
  'report.errorLink': 'Escribe un enlace completo que empiece por https:// o http://.',
  'report.errorNoteRequired': 'Cuéntanos qué está mal.',
  'report.errorNoteTooLong': 'El texto es demasiado largo. Acórtalo a 1000 caracteres.',
  'report.failed':
    'No se pudo enviar tu informe. Todo lo que escribiste sigue aquí. Revisa tu conexión e inténtalo de nuevo.',
  'report.limited':
    'Demasiados informes desde esta conexión en la última hora. Tu informe sigue aquí: envíalo más tarde.',
  // sent view
  'report.sentTitle': 'Gracias, hemos recibido tu informe',
  'report.sentBody':
    'Un editor lo comprueba con las fuentes. Verás qué pasó con él en Mis envíos › Informes y en esta página.',
  'report.youSuggested': 'Sugeriste {value}',
  'report.done': 'Listo',
  'report.seeReports': 'Ver tus informes',
  // already-reported view
  'report.existingBody':
    'Ya informaste de esta moneda. Los editores leen todos los informes, así que no hace falta enviarlo otra vez.',
  'report.sentOn': 'Enviado el {date}',
  'report.another': 'Informar de otro problema',
  // discard confirm
  'report.discardTitle': '¿Descartar tu informe?',
  'report.discard': 'Descartar',
  'report.keepEditing': 'Seguir editando',
  // "Your reports on this coin" card
  'report.cardLabel': 'Tus informes sobre esta moneda',
  'report.cardItem': 'Tu informe: {category}',
  'report.cardFixedHint': 'La página muestra el valor nuevo cuando se actualiza el catálogo.',
  'report.seeAll': 'Ver todos tus informes',
  // status pill
  'report.status.open': 'Abierto',
  'report.status.fixed': 'Corregido',
  'report.status.wont_fix': 'No se corregirá',
  'report.status.duplicate': 'Duplicado',
  // My submissions › Reports
  'myReports.tabCoins': 'Monedas',
  'myReports.tabReports': 'Informes',
  'myReports.line': '{category} · {date}',
  'myReports.lineSuggested': '{category} · Sugeriste {value} · {date}',
  'myReports.editor': 'Editor:',
  'myReports.empty':
    'Todavía no has informado de ningún error en los datos. Puedes hacerlo desde la página de cualquier moneda.',
  'myReports.errorLoading': 'Algo salió mal al cargar tus informes. Inténtalo de nuevo.',
  // Admin heading and tabs
  'adminReports.title': 'Administración',
  'adminReports.tabSubmissions': 'Envíos',
  'adminReports.tabReports': 'Informes',
  'adminReports.openPill': '{n} abiertos',
  // Admin › Reports filters, notice and summary
  'adminReports.status': 'Estado',
  'adminReports.filterAll': 'Todos',
  'adminReports.category': 'Categoría',
  'adminReports.allCategories': 'Todas las categorías',
  'adminReports.notice':
    'Los informes nunca cambian el catálogo. Para corregir uno, corrige la moneda en su archivo de fixtures (y su fuente guardada), ejecuta la importación y marca el informe como corregido. Quien informó ve «Corregido» con tu respuesta; la página muestra el valor nuevo tras la importación.',
  'adminReports.summary': '{coins} monedas · {reports} informes · los más antiguos primero',
  'adminReports.summaryOne': '1 moneda · 1 informe · los más antiguos primero',
  'adminReports.summaryOneCoin': '1 moneda · {reports} informes · los más antiguos primero',
  'adminReports.truncated': '· se muestran los 200 más antiguos',
  // coin card
  'adminReports.countOpen': '{n} abiertos',
  'adminReports.countOther': '{n} informes',
  'adminReports.countOne': '1 informe',
  'adminReports.fromFixtures': 'De fixtures',
  'adminReports.userSubmitted': 'Enviada por un usuario',
  'adminReports.userSubmittedNote':
    'Esta moneda llegó como envío de un usuario. Si ningún archivo de fixtures la tiene, la importación no puede corregirla: añádela a un fixture (la siguiente importación la actualizará) o cierra el informe con una respuesta.',
  'adminReports.openCoin': 'Abrir la página de la moneda',
  'adminReports.photos': 'Fotos: {kinds}',
  'adminReports.photosNone': 'Sin fotos',
  'adminReports.photoObverse': 'anverso',
  'adminReports.photoReverse': 'reverso',
  'adminReports.photoTwoSided': 'ambas caras',
  // report row actions and reply form
  'adminReports.markFixed': 'Marcar corregido',
  'adminReports.markWontFix': 'No se corregirá',
  'adminReports.markDuplicate': 'Duplicado',
  'adminReports.confirmFixed': 'Marcar corregido',
  'adminReports.confirmWontFix': 'Marcar «no se corregirá»',
  'adminReports.confirmDuplicate': 'Marcar duplicado',
  'adminReports.reopen': 'Reabrir',
  'adminReports.replyLabel': 'Respuesta para quien informó (opcional)',
  'adminReports.fixedHint': 'Corregido en fixtures; visible tras la próxima importación.',
  // empty states
  'adminReports.emptyOpenTitle': 'No hay informes abiertos',
  'adminReports.emptyOpenBody': 'Cuando alguien informa de un error en los datos, aparece aquí, agrupado por moneda.',
  'adminReports.emptyFiltered': 'Ningún informe coincide con estos filtros.',
  // live region messages
  'adminReports.liveFixed': 'Informe marcado como corregido.',
  'adminReports.liveWontFix': 'Informe marcado como «no se corregirá».',
  'adminReports.liveDuplicate': 'Informe marcado como duplicado.',
  'adminReports.liveReopened': 'Informe reabierto.',
};

export default reports;
