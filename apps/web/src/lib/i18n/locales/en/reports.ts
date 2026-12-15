// English dictionary, reports area: the "Report a data issue" drawer and links on a coin page,
// My submissions › Reports, and Admin › Reports.
// Merged into the full dictionary by `./index.ts` (see that file for the typing).
const reports = {
  // coin page links
  'report.link': 'Report a data issue',
  'report.photoLink': 'Report a photo issue',
  // the drawer: title, question and the category rows
  'report.title': 'Report a data issue',
  'report.question': 'What looks wrong?',
  'report.category.photo': 'Wrong photo or wrong side',
  'report.category.photo_licence': 'Photo licence or attribution',
  'report.category.mintage': 'Mintage',
  'report.category.key_date': 'Key-date flag',
  'report.category.year': 'Year',
  'report.category.mint_mark': 'Mint mark or variety',
  'report.category.specs': 'Specs',
  'report.category.specsLong': 'Specs (diameter, weight, thickness, material)',
  'report.category.duplicate': 'Duplicate of another coin',
  'report.category.other': 'Something else',
  // current values next to each category
  'report.now': 'now {value}',
  'report.notRecorded': 'not recorded',
  'report.none': 'none',
  'report.yes': 'Yes',
  'report.no': 'No',
  'report.alreadyReported': '(already reported)',
  // value fields, source and note
  'report.field.mintage': 'Correct mintage (optional)',
  'report.field.year': 'Correct year (optional)',
  'report.field.keyDate': 'Should it be a key date? (optional)',
  'report.field.mintMark': 'Correct mint mark or variety (optional)',
  'report.field.specs': 'Correct values (optional)',
  'report.field.specsPlaceholder': 'for example 19.00 mm, 3.11 g',
  'report.field.duplicate': 'Link to the other coin (optional)',
  'report.source': 'Source link (optional)',
  'report.note': 'Anything else we should know? (optional)',
  'report.counter': '{n} / {max}',
  // footer
  'report.private': 'Only you and the catalog editors see this.',
  'report.notInstant': "A report doesn't change the coin straight away: an editor checks it first.",
  'report.send': 'Send report',
  'report.sending': 'Sending…',
  'report.tryAgain': 'Try again',
  // validation and send errors
  'report.errorCategory': 'Choose what looks wrong.',
  'report.errorMintage': 'Enter a whole number, for example 484,000.',
  'report.errorYear': 'Enter a year from 1700 to {max}.',
  'report.errorTextTooLong': 'Shorten this to {max} characters.',
  'report.errorLink': 'Enter a full link starting with https:// or http://.',
  'report.errorNoteRequired': "Tell us what's wrong.",
  'report.errorNoteTooLong': 'The text is too long. Shorten it to 1,000 characters.',
  'report.failed':
    "Couldn't send your report. Everything you wrote is still here. Check your connection and try again.",
  'report.limited':
    'Too many reports from this connection in the last hour. Your report is still here: send it again later.',
  // sent view
  'report.sentTitle': 'Thanks, your report is in',
  'report.sentBody':
    "An editor checks it against the sources. You'll see what happened to it under My submissions › Reports, and on this page.",
  'report.youSuggested': 'You suggested {value}',
  'report.done': 'Done',
  'report.seeReports': 'See your reports',
  // already-reported view
  'report.existingBody':
    "You already reported this coin. Editors read every report, so there's no need to send it again.",
  'report.sentOn': 'Sent {date}',
  'report.another': 'Report a different problem',
  // discard confirm
  'report.discardTitle': 'Discard your report?',
  'report.discard': 'Discard',
  'report.keepEditing': 'Keep editing',
  // "Your reports on this coin" card
  'report.cardLabel': 'Your reports on this coin',
  'report.cardItem': 'Your report: {category}',
  'report.cardFixedHint': 'The page shows the new value once the catalog is updated.',
  'report.seeAll': 'See all your reports',
  // status pill
  'report.status.open': 'Open',
  'report.status.fixed': 'Fixed',
  'report.status.wont_fix': "Won't fix",
  'report.status.duplicate': 'Duplicate',
  // My submissions › Reports
  'myReports.tabCoins': 'Coins',
  'myReports.tabReports': 'Reports',
  'myReports.line': '{category} · {date}',
  'myReports.lineSuggested': '{category} · You suggested {value} · {date}',
  'myReports.editor': 'Editor:',
  'myReports.empty': "You haven't reported any data issues yet. You can report one from any coin's page.",
  'myReports.errorLoading': 'Something went wrong loading your reports. Please try again.',
  // Admin heading and tabs
  'adminReports.title': 'Admin',
  'adminReports.tabSubmissions': 'Submissions',
  'adminReports.tabReports': 'Reports',
  'adminReports.openPill': '{n} open',
  // Admin › Reports filters, notice and summary
  'adminReports.status': 'Status',
  'adminReports.filterAll': 'All',
  'adminReports.category': 'Category',
  'adminReports.allCategories': 'All categories',
  'adminReports.notice':
    'Reports never change the catalog. To fix one, correct the coin in its fixture file (and its saved source), run the import, then mark the report Fixed. The reporter sees "Fixed" with your reply; the page shows the new value after the import.',
  'adminReports.summary': '{coins} coins · {reports} reports · oldest first',
  'adminReports.summaryOne': '1 coin · 1 report · oldest first',
  'adminReports.summaryOneCoin': '1 coin · {reports} reports · oldest first',
  'adminReports.truncated': '· showing the oldest 200',
  // coin card
  'adminReports.countOpen': '{n} open',
  'adminReports.countOther': '{n} reports',
  'adminReports.countOne': '1 report',
  'adminReports.fromFixtures': 'From fixtures',
  'adminReports.userSubmitted': 'User-submitted',
  'adminReports.userSubmittedNote':
    "This coin came from a user submission. If no fixture file has it, the import can't correct it: add it to a fixture (the next import then updates it), or close the report with a reply.",
  'adminReports.openCoin': 'Open coin page',
  'adminReports.photos': 'Photos: {kinds}',
  'adminReports.photosNone': 'No photos',
  'adminReports.photoObverse': 'obverse',
  'adminReports.photoReverse': 'reverse',
  'adminReports.photoTwoSided': 'two-sided',
  // report row actions and reply form
  'adminReports.markFixed': 'Mark fixed',
  'adminReports.markWontFix': "Won't fix",
  'adminReports.markDuplicate': 'Duplicate',
  'adminReports.confirmFixed': 'Mark fixed',
  'adminReports.confirmWontFix': "Mark won't fix",
  'adminReports.confirmDuplicate': 'Mark duplicate',
  'adminReports.reopen': 'Reopen',
  'adminReports.replyLabel': 'Reply to the reporter (optional)',
  'adminReports.fixedHint': 'Fixed in fixtures, live after the next import.',
  // empty states
  'adminReports.emptyOpenTitle': 'No open reports',
  'adminReports.emptyOpenBody': 'When a collector reports a data issue, it shows up here, grouped by coin.',
  'adminReports.emptyFiltered': 'No reports match these filters.',
  // live region messages
  'adminReports.liveFixed': 'Report marked fixed.',
  'adminReports.liveWontFix': "Report marked won't fix.",
  'adminReports.liveDuplicate': 'Report marked duplicate.',
  'adminReports.liveReopened': 'Report reopened.',
} as const;

export default reports;
