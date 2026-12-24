/**
 * ==========================================================================================
 *  USERS DATA: the shape of a user, role colours, and the demo users other sample pages still use
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link CompanyUser}: a real user from the backend, as the Users page shows it
 *   2. {@link roleStyle}: the badge colour and approval level of a role
 *   3. {@link User} / {@link SAMPLE_USERS}: the demo user shape and list, still used by the approval hierarchy,
 *      security and other sample pages until they move to the real API
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Real users

/** A real user (GET /api/v1/users), as the Users page shows it. */
export type CompanyUser = {
  id: string
  name: string
  firstName: string
  middleName: string
  lastName: string
  email: string
  phone: string
  position: string
  country: string
  region: string
  district: string
  roleId: string | null
  role: string | null
  /** the fixed role key (ADMIN / MANAGER / ACCOUNTANT); null for a custom role */
  roleCode: string | null
  /** the branch of the user's role; null = head office */
  branchId: string | null
  /** the branch name, or "Head Branch" */
  branch: string
  active: boolean
  /** false = invited, but has not set a password yet */
  verified: boolean
  created: string
}

// #endregion

// #region Role colours

/** The known role names. */
export const ROLES = ['Admin', 'Loan Officer', 'Approver', 'Collector'] as const
/** One known role name. */
export type RoleName = (typeof ROLES)[number]

/** The badge colour and approval level of each known role (see the approval hierarchy). */
export const ROLE_STYLE: Record<RoleName, { color: string; level: string }> = {
  Admin: { color: 'red', level: 'Approval level 1 · Admin' },
  'Loan Officer': { color: 'blue', level: 'Approval level 2 · Manager' },
  Approver: { color: 'violet', level: 'Approval level 3 · Committee' },
  Collector: { color: 'teal', level: 'No approval level' },
}

/** The plain style for any other role. */
const DEFAULT_STYLE = { color: 'gray', level: 'No approval level' }

/** The style of a role; unknown roles get the plain style. */
export const roleStyle = (role: string | null) =>
  role && role in ROLE_STYLE ? ROLE_STYLE[role as RoleName] : DEFAULT_STYLE

// #endregion

// #region Demo users (sample pages only)

/** A demo user (number id), used by the sample pages. */
export type User = {
  id: number
  name: string
  firstName?: string
  middleName?: string
  lastName?: string
  username: string
  email: string
  phone: string
  role: string | null
  roleId?: number | null
  active: boolean
  twoFactor: boolean
  lastLogin: string | null
  created: string
}

/** SAMPLE ONLY: the demo users for the approval hierarchy and security pages. */
export const SAMPLE_USERS: User[] = [
  { id: 1, name: 'Admin User', username: 'admin', email: 'admin@demofinance.co.tz', phone: '0700000001', role: 'Admin', active: true, twoFactor: true, lastLogin: '2026-10-27', created: '2026-01-05' },
  { id: 2, name: 'Asha Mrema', username: 'asha', email: 'asha@demofinance.co.tz', phone: '0713222111', role: 'Loan Officer', active: true, twoFactor: false, lastLogin: '2026-10-26', created: '2026-01-12' },
  { id: 3, name: 'Juma Bakari', username: 'juma', email: 'juma@demofinance.co.tz', phone: '0754333222', role: 'Loan Officer', active: true, twoFactor: false, lastLogin: '2026-10-24', created: '2026-02-03' },
  { id: 4, name: 'Credit Committee', username: 'committee', email: 'committee@demofinance.co.tz', phone: '0765444333', role: 'Approver', active: true, twoFactor: true, lastLogin: '2026-10-20', created: '2026-02-10' },
  { id: 5, name: 'Rehema Salim', username: 'rehema', email: 'rehema@demofinance.co.tz', phone: '0688555666', role: 'Collector', active: true, twoFactor: false, lastLogin: '2026-10-22', created: '2026-04-18' },
  { id: 6, name: 'Daudi Mwanga', username: 'daudi', email: 'daudi@demofinance.co.tz', phone: '0654777888', role: 'Collector', active: false, twoFactor: false, lastLogin: '2026-08-15', created: '2026-03-01' },
  { id: 7, name: 'Neema Kileo', username: 'neema', email: 'neema@demofinance.co.tz', phone: '0712345678', role: null, active: true, twoFactor: false, lastLogin: null, created: '2026-10-25' },
]

// #endregion
