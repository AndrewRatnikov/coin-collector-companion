// English dictionary, account area: login, forgotPassword, resetPassword, signup and settings keys.
// Merged into the full dictionary by `./index.ts` (see that file for the typing).
const account = {
  // login
  'login.title': 'Log in',
  'login.submit': 'Log in',
  'login.forgotPasswordLink': 'Forgot password?',
  'login.signupLink': 'New here? Create an account',
  'login.passwordResetNotice': 'Your password was reset. Log in with your new password.',
  'login.googleErrorCancelled': 'Google sign-in was cancelled. You can try again or log in with your email.',
  'login.googleErrorState': 'Your Google sign-in expired or was started in another window. Please try again.',
  'login.googleErrorUnverified': "Your Google account's email isn't verified, so we can't use it to sign you in.",
  'login.googleErrorFailed': "We couldn't sign you in with Google. Please try again.",
  'login.googleErrorUnknown': 'Something went wrong signing you in. Please try again.',

  // Continue with Google (login and signup) and the /auth/callback page
  'googleSignIn.continue': 'Continue with Google',
  'googleSignIn.divider': 'or',
  'authCallback.signingIn': 'Signing you in…',

  // forgot / reset password
  'forgotPassword.title': 'Reset your password',
  'forgotPassword.intro': "Enter the email for your account and we'll send you a link to set a new password.",
  'forgotPassword.submit': 'Send reset link',
  'forgotPassword.sent': "If an account exists for that email, we've sent a link to reset your password. The link expires in 1 hour.",
  'forgotPassword.tooManyRequests': 'Too many reset requests. Please try again later.',
  'forgotPassword.backToLogin': 'Back to log in',
  'resetPassword.title': 'Choose a new password',
  'resetPassword.newPasswordLabel': 'New password',
  'resetPassword.confirmPasswordLabel': 'Confirm new password',
  'resetPassword.passwordsDoNotMatch': 'Passwords do not match',
  'resetPassword.submit': 'Set new password',
  'resetPassword.invalidLink': 'This reset link is invalid or has expired.',
  'resetPassword.requestNewLink': 'Request a new link',

  // signup
  'signup.title': 'Sign up',
  'signup.confirmPasswordLabel': 'Confirm password',
  'signup.passwordsDoNotMatch': 'Passwords do not match',
  'signup.submit': 'Sign up',
  'signup.logInLink': 'Already have an account? Log in',
  'signup.passwordHint': 'At least 8 characters',
  'signup.passwordTooShort': 'Use at least 8 characters.',

  // settings
  'settings.title': 'Settings',
  'settings.emailLabel': 'Email',
  'settings.memberSinceLabel': 'Member since',
  'settings.changePasswordTitle': 'Change password',
  'settings.currentPasswordLabel': 'Current password',
  'settings.newPasswordLabel': 'New password',
  'settings.confirmNewPasswordLabel': 'Confirm new password',
  'settings.passwordsDoNotMatch': 'Passwords do not match',
  'settings.changePasswordSubmit': 'Change password',
  'settings.changePasswordSuccess': 'Password changed successfully.',
  'settings.changePasswordError': 'Something went wrong changing your password. Please try again.',
  'settings.accountTabLabel': 'Account',
  'settings.feedbackTabLabel': 'Feedback',
  'settings.feedbackTitle': 'Send feedback',
  'settings.feedbackTextLabel': 'Your feedback',
  'settings.feedbackSubmit': 'Submit feedback',
  'settings.feedbackSuccess': 'Thanks for your feedback!',
  'settings.feedbackError': 'Something went wrong sending your feedback. Please try again.',
  'settings.feedbackValidationEmpty': 'Please enter some feedback before submitting.',
  'settings.feedbackValidationTooLong': 'Feedback must be 2000 characters or fewer.',
  'settings.deleteAccountTitle': 'Delete account',
  'settings.deleteAccountIntro': 'Permanently delete your account and personal data.',
  'settings.deleteAccountOpen': 'Delete account',
  'settings.deleteAccountWhatIsDeleted': 'This permanently deletes your sets, your collection, your feedback and your data reports.',
  'settings.deleteAccountWhatStays': 'Coins you submitted to the catalog stay in the catalog, no longer linked to you.',
  'settings.deleteAccountPasswordLabel': 'Current password',
  'settings.deleteAccountAcknowledge': 'I understand this cannot be undone',
  'settings.deleteAccountSubmit': 'Permanently delete my account',
  'settings.deleteAccountCancel': 'Cancel',
  'settings.deleteAccountWrongPassword': 'Password is incorrect.',
  'settings.deleteAccountError': 'Something went wrong deleting your account. Please try again.',
  'settings.signedInWithGoogle': 'Signed in with Google',
  'settings.setPasswordTitle': 'Set a password',
  'settings.setPasswordSubmit': 'Set password',
  'settings.setPasswordSuccess': 'Password set. You can now also log in with your email and this password.',
  'settings.deleteAccountEmailLabel': 'Your account email',
  'settings.deleteAccountWrongEmail': "That email doesn't match your account.",
  // install the app
  'settings.installTitle': 'Install the app',
  'settings.installBody':
    'Open Coin Companion from your home screen and read your saved want lists without a connection.',
  'settings.installButton': 'Install',
  'settings.installStepShare': 'Tap Share in your browser.',
  'settings.installStepAdd': 'Choose “Add to Home Screen”.',
  'settings.installNote':
    'The installed app has its own storage: sign in there and open each list once while you’re online.',
} satisfies Record<string, string>;

export default account;
