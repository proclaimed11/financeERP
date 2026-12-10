/**
 * ==========================================================================================
 *  COMPANY PROFILE DATA: the choices and checks used by the Company Profile page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link CURRENCIES}: the currencies a company can pick (the same as at registration)
 *   2. {@link isPhone}: checks a phone number before saving
 *   3. {@link fileProblem}: checks a logo or certificate file before uploading
 *   4. {@link SAMPLE_PROFILE}: old sample details, used only by the hidden loan pages' printouts
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Choices and checks

/** The currencies offered (registration offers the same two). */
export const CURRENCIES = [
  { value: 'TZS', label: 'TZS · Tanzanian shilling' },
  { value: 'USD', label: 'USD · US dollar' },
]

/** A phone number: 9 to 15 digits, an optional leading +, spaces ignored (e.g. +255 700 000 000). */
export const isPhone = (value: string) => /^\+?\d{9,15}$/.test(value.replace(/\s+/g, ''))

/** What each upload accepts: file types, how they are named to the user, and the largest size. */
export const UPLOADS = {
  logo: { accept: 'image/png,image/jpeg,image/webp', types: ['image/png', 'image/jpeg', 'image/webp'], label: 'PNG, JPG or WebP', maxMb: 2 },
  certificate: {
    accept: 'application/pdf,image/png,image/jpeg',
    types: ['application/pdf', 'image/png', 'image/jpeg'],
    label: 'PDF, PNG or JPG',
    maxMb: 2,
  },
} as const

/** Why a file cannot be uploaded, or null when it is fine. */
export function fileProblem(kind: keyof typeof UPLOADS, file: File): string | null {
  const rule = UPLOADS[kind]
  if (!(rule.types as readonly string[]).includes(file.type)) return `Choose a ${rule.label} file`
  if (file.size > rule.maxMb * 1024 * 1024) return `The file is larger than ${rule.maxMb} MB`
  return null
}

// #endregion

// #region Old sample (hidden loan pages only)

/** The old sample profile; only the hidden loan pages' contract printouts still read it. */
export const SAMPLE_PROFILE = {
  companyName: 'Demo Microfinance',
  email: 'support@demofinance.co.tz',
  phone: '+255 700 000 000',
  location: 'Dar es Salaam, Tanzania',
  contractTitle: 'LOAN AGREEMENT',
}

// #endregion
