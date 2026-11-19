export const authLayoutContent = {
  brand: 'Keynest',
  backToHome: 'Back to home',
  sideLabel: 'Your personal password vault',
  sideTitle: 'A simpler way to keep your logins close.',
  sideDescription:
    'Save the sign-in details you use every day, then find them in one place when it is time to log in.',
  sidePoints: [
    'Keep website, username, and password together',
    'Reveal a saved password only when you need it',
    'Get a one-time recovery code for your account',
  ],
  privacyNote: 'Your vault passwords are encrypted before they are stored.',
}

export const loginContent = {
  eyebrow: 'Welcome back',
  title: 'Log in to Keynest',
  description: 'Enter the email and password for your account.',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  passwordLabel: 'Password',
  passwordPlaceholder: 'Enter your password',
  emailRequired: 'Email is required.',
  emailInvalid: 'Enter a valid email address.',
  passwordRequired: 'Password is required.',
  passwordMinLength: 'Use at least 8 characters.',
  passwordUppercase: 'Add at least one uppercase letter.',
  passwordSpecialCharacter: 'Add at least one special character.',
  passwordTooLong: 'That password is too long. Please choose a shorter one.',
  submit: 'Log in',
  submitting: 'Logging in...',
  forgotPassword: 'Forgot password?',
  switchPrompt: 'New to Keynest?',
  switchAction: 'Create an account',
}

export const forgotPasswordContent = {
  eyebrow: 'Account recovery',
  title: 'Reset your password',
  description:
    'Enter the recovery code you saved, then choose a new password for your account.',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  recoveryCodeLabel: 'Recovery code',
  recoveryCodePlaceholder: 'Enter your recovery code',
  recoveryCodeHint: 'Use the latest recovery code issued for your account.',
  newPasswordLabel: 'New password',
  newPasswordPlaceholder: 'At least 8 characters',
  confirmPasswordLabel: 'Confirm new password',
  confirmPasswordPlaceholder: 'Enter your new password again',
  passwordHint:
    'Use at least 8 characters, one uppercase letter, and one special character.',
  emailRequired: 'Email is required.',
  emailInvalid: 'Enter a valid email address.',
  recoveryCodeRequired: 'Recovery code is required.',
  passwordRequired: 'New password is required.',
  passwordMinLength: 'Use at least 8 characters.',
  passwordUppercase: 'Add at least one uppercase letter.',
  passwordSpecialCharacter: 'Add at least one special character.',
  confirmationRequired: 'Please confirm your new password.',
  submit: 'Reset password',
  submitting: 'Updating password...',
  loginPrompt: 'Remembered your password?',
  loginAction: 'Back to log in',
  passwordMismatch: 'The passwords do not match.',
  passwordTooLong: 'That password is too long. Please choose a shorter one.',
  invalidRecoveryCode:
    'We could not verify that email and recovery code together. Check the email and enter the latest recovery code.',
  resetDetailsInvalid:
    'Some information is missing or invalid. Check the email, recovery code, and new password fields.',
  recoveryCodeConflict:
    'This recovery code was already used. Enter your latest recovery code and try again.',
  resetServerError:
    'We could not complete the password reset because of a server issue. Please try again later.',
  recoverySuccessTitle: 'Password updated',
  recoverySuccessDescription:
    'Save this new recovery code. Your previous code can no longer be used.',
  recoverySuccessContinue: 'I saved my code. Continue to log in',
  missingNewRecoveryCode:
    'Your password was updated, but we could not show your new recovery code. Please contact support before leaving.',
}

export const registerContent = {
  eyebrow: 'Get started',
  title: 'Create your account',
  description: 'Set up your account to start organizing your logins.',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  nameLabel: 'Your name',
  namePlaceholder: 'Enter your name',
  nameRequired: 'Name is required.',
  nameTooLong: 'Name must be 80 characters or fewer.',
  passwordLabel: 'Create a password',
  passwordPlaceholder: 'At least 8 characters',
  passwordHint:
    'Use at least 8 characters, one uppercase letter, and one special character.',
  emailRequired: 'Email is required.',
  emailInvalid: 'Enter a valid email address.',
  passwordRequired: 'Password is required.',
  passwordMinLength: 'Use at least 8 characters.',
  passwordUppercase: 'Add at least one uppercase letter.',
  passwordSpecialCharacter: 'Add at least one special character.',
  passwordTooLong: 'That password is too long. Please choose a shorter one.',
  submit: 'Create account',
  submitting: 'Creating account...',
  switchPrompt: 'Already have an account?',
  switchAction: 'Log in',
  recoveryTitle: 'Save your recovery code',
  successMessage: 'Your account has been created successfully.',
  recoveryDescription:
    'This code is shown only once. Save it securely for account recovery. It is separate from your vault recovery key.',
  recoveryCopy: 'Copy code',
  recoveryCopied: 'Copied',
  recoveryDownload: 'Download .txt',
  accountRecoveryDownload: 'Download account code .txt',
  recoveryDownloaded: 'Downloaded',
  recoveryContinue: 'I saved my code. Continue to log in',
  recoveryCopyError: 'Could not copy the code. Select and copy it manually.',
  missingRecoveryCode:
    'Your account may have been created, but the recovery code is not available. Please contact support before trying again.',
}

export const passwordVisibilityContent = {
  show: 'Show password',
  hide: 'Hide password',
}
