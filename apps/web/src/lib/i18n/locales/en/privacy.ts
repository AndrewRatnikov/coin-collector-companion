// English dictionary, privacy area: the `/privacy` page (what the app stores, Sentry, PostHog).
// Merged into the full dictionary by `./index.ts` (see that file for the typing).
const privacy = {
  'privacy.title': 'Privacy',
  'privacy.intro': 'What Coin Companion keeps about you, and what it sends to other services.',
  'privacy.storedHeading': 'What the app stores',
  'privacy.storedBody':
    'Your account email, a hash of your password if you set one, your Google account id if you sign in with Google, the sets you build, and the coins you mark as owned with their grades, and the copies, prices and private notes you save for them. If you report a data issue on a coin, we keep the report (its category, your note, any link and suggested value) with your account; only you and the catalog editors see it, and it is deleted with your account. Nothing else.',
  'privacy.savedListsBody':
    'Want lists you open are saved on your device and removed when you sign out.',
  'privacy.markedCoinsBody':
    'Coins you mark as owned on a want list are kept on your device, under your account, until they are saved: the coin’s id, its label and the time you marked it. That record can stay for a while after the coin is saved, so older saved lists stay correct. It is removed when you sign out or delete your account. If the server ends your session, it stays on the device and unsaved coins are sent after you sign in again with the same account.',
  'privacy.sharedSetsBody':
    'Anyone can open a set you build and see its list of coins. Which of those coins you own and which are missing becomes public only if you turn on “Show my progress” for that set. You can turn it off at any time.',
  'privacy.googleHeading': 'Signing in with Google',
  'privacy.googleBody':
    'If you sign in with Google, Google shares your name, your email address and your Google account id with us. We store only the email and the account id.',
  'privacy.errorsHeading': 'Error reports',
  'privacy.errorsBody':
    'When something breaks, an error report goes to Sentry. It carries no email, IP address, cookies, form contents or page addresses with their query part. Some visits also send a replay of the page layout with all text, inputs and images hidden.',
  'privacy.analyticsHeading': 'Visit counts',
  'privacy.analyticsBody':
    'PostHog counts visits and a few actions (signing up, pressing a sign-up button on a checklist, set or coin page, creating or copying a set, marking coins owned, printing or downloading a want list, printing a checklist or a collector’s set, catalog searches that find nothing, and sending a data report, with its category only, and opening your stats page, with none of its numbers). For a catalog search that finds nothing it receives only the filters and the search text, shortened to 40 characters. It sets no cookies, stores nothing in your browser, and never receives your email, account id or set names.',
} as const;

export default privacy;
