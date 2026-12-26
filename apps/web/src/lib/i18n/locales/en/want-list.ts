// English dictionary, want-list area: the combined want list across all sets (`/want-list`),
// plus the link to it from a set's missing page.
// Merged into the full dictionary by `./index.ts` (see that file for the typing).
const wantList = {
  // header
  'wantList.title': 'Want list',
  'wantList.subtitle': 'Across your {n} sets · {m} missing · {k} to upgrade',
  'wantList.printButton': 'Print',
  'wantList.downloadCsv': 'Download CSV',
  // sections
  'wantList.sectionMissing': 'Missing',
  'wantList.sectionUpgrade': 'Upgrade wanted',
  'wantList.upgradeNote': 'Owned, but below the minimum grade of the sets listed.',
  'wantList.nothingMissing': 'Nothing missing.',
  'wantList.nothingWanted': 'Nothing missing across your sets.',
  'wantList.plain': '(plain)',
  'wantList.keyLegend': '★ = key date',
  'wantList.whichSets': 'Which sets?',
  // loading, error, no sets
  'wantList.loadingLabel': 'Loading your want list',
  'wantList.errorTitle': 'We couldn’t load your want list.',
  'wantList.errorBody': 'Check your connection and try again.',
  'wantList.retry': 'Try again',
  'wantList.noSets': 'You don’t have any sets yet. Create one to start your want list.',
  'wantList.newSetLink': 'Create a set',
  // link from a set's missing page
  'wantList.allSetsLink': 'Want list for all your sets',
  // saved copies: the status line on both list pages, and the /offline page
  'wantList.savedOffline': 'Offline. Saved {date}.',
  'wantList.savedNotRefreshed': 'Couldn’t refresh. Saved {date}.',
  'wantList.notSaved': 'This list isn’t saved on this device. Open it once while you’re online.',
  'wantList.savedListsTitle': 'Saved want lists',
  'wantList.savedListsIntro': 'You can read these lists without a connection.',
  'wantList.savedListsEmpty':
    'No want lists are saved on this device. Open one while you’re online to save it.',
  'wantList.savedOn': 'Saved {date}',
  // marking missing coins as owned, and the marks the server doesn't have yet
  'wantList.markCoins': 'Mark coins',
  'wantList.markDone': 'Done',
  'wantList.markCoinLabel': 'Mark {coin} as owned',
  'wantList.markedToast': 'Marked {coin} as owned.',
  'wantList.markFailed': 'Couldn’t mark {coin}. It can’t be saved on this device.',
  'wantList.waitingOne': '1 coin waiting to be saved',
  'wantList.waitingOther': '{n} coins waiting to be saved',
  'wantList.droppedTitle':
    'These coins couldn’t be saved because they’re no longer in the catalog:',
} as const;

export default wantList;
