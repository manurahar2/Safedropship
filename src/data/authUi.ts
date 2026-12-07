/* Shared tokens for the two auth cards (login and signup). They live outside the
   component file so fast refresh keeps working when only the shell changes. */

export const YEAR = new Date().getFullYear()

/** SafeDropship's call-to-action orange, the one CJdropshipping uses. */
export const PRIMARY = '#F4511E'

/** "Remember me" keeps only the email on this device, never the password. */
export const REMEMBER_KEY = 'sd.login.email'

/** One input style for every field on both auth pages, so they never drift. */
export const inputClass =
  'w-full rounded-md border border-[#D9DDE3] bg-white px-3.5 py-3 text-[14px] text-[#1F2329] outline-none transition placeholder:text-[#9AA1AB] focus:border-[#F4511E] focus:ring-1 focus:ring-[#F4511E]'

/** Firebase's error codes, said the way a seller can act on them. */
export function friendlyError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'That email and password don’t match an account. Use “Forgot your password?” if you need a reset.'
  }
  if (code.includes('email-already-in-use')) return 'That email already has an account. Log in instead.'
  if (code.includes('weak-password')) return 'Use at least 6 characters for your password.'
  if (code.includes('invalid-email')) return 'Enter a valid email address.'
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'The Google window was closed before it finished. Click Google again — the previous attempt is not cancelled.'
  }
  if (code.includes('sign-in-in-progress')) return 'A sign-in window is already open. Finish it there.'
  if (code.includes('unauthorized-domain')) {
    return 'This domain is not authorised for Google sign-in in Firebase Console → Authentication → Settings → Authorized domains.'
  }
  if (code.includes('operation-not-allowed')) return 'Google sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method.'
  if (code.includes('network-request-failed')) return 'Network problem reaching Firebase. Check your connection and try again.'
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a minute and try again.'
  return message
}
