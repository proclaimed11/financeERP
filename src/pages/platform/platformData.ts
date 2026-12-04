/**
 * ==========================================================================================
 *  PLATFORM DATA: labels and colours for the master dashboard, plus the Admins page samples
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link APPROVAL_LABEL} / {@link APPROVAL_COLOR}: a company's review state (real data)
 *   2. {@link COMPANY_STATUS_LABEL} / {@link COMPANY_STATUS_COLOR}: on or off (real data)
 *   3. {@link BUSINESS_TYPE_LABEL}: Company or Individual (real data)
 *   4. {@link formatDate}: dates as "04 Dec 2026"
 *   5. {@link usePlatformData}: SAMPLE users for the Platform Admins page only, until it is wired
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useSyncExternalStore } from 'react'

// #region Labels for the real data (/api/v1/platform)

/** A company's review state, as words. */
export const APPROVAL_LABEL: Record<string, string> = {
  PENDING_REVIEW: 'Pending approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}
/** A company's review state, as a badge colour. */
export const APPROVAL_COLOR: Record<string, string> = { PENDING_REVIEW: 'yellow', APPROVED: 'green', REJECTED: 'red' }

/** On / off switch of a company, as words. */
export const COMPANY_STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', DISABLED: 'Disabled' }
/** On / off switch of a company, as a badge colour. */
export const COMPANY_STATUS_COLOR: Record<string, string> = { ACTIVE: 'green', DISABLED: 'gray' }

/** Company or Individual, as words. */
export const BUSINESS_TYPE_LABEL: Record<string, string> = { COMPANY: 'Company', INDIVIDUAL: 'Individual' }

/** A label from a map, or the raw value when unknown, or a dash when empty. */
export const labelOf = (map: Record<string, string>, value: string | null | undefined) =>
  value ? (map[value] ?? value) : '—'

/** "2026-12-04T..." -> "04 Dec 2026". */
export const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

// #endregion

// #region SAMPLE data: Platform Admins page only (replace when that page uses /api/v1/platform/users)

/** A sample platform user. */
export type PlatformUser = {
  id: string
  companyId: string
  firstName: string
  lastName: string
  email: string
  companyPosition: string
  roleName: string
  active: boolean
  verified: boolean
  platformAdmin: boolean
  createdAt: string
}

/** The sample "me": cannot change their own flag. */
export const ME_USER_ID = 'u-001'

/** Sample company names, only so the Admins page can show where each admin works. */
const sampleCompanies = [
  { id: 'c-01', companyBusinessName: 'Platform Operations' },
  { id: 'c-02', companyBusinessName: 'Demo Microfinance' },
]

/** Builds one sample user. */
const user = (
  id: string,
  companyId: string,
  firstName: string,
  lastName: string,
  email: string,
  companyPosition: string,
  extra: Partial<PlatformUser> = {},
): PlatformUser => ({
  id,
  companyId,
  firstName,
  lastName,
  email,
  companyPosition,
  roleName: 'Admin',
  active: true,
  verified: true,
  platformAdmin: true,
  createdAt: '2026-06-01T08:00:00Z',
  ...extra,
})

const initialUsers: PlatformUser[] = [
  user('u-001', 'c-01', 'Platform', 'Admin', 'superadmin@finerp.com', 'Platform owner', { createdAt: '2026-01-05T08:00:00Z' }),
  user('u-002', 'c-01', 'Grace', 'Mushi', 'grace@finerp.com', 'Support lead'),
  user('u-003', 'c-02', 'Jane', 'Doe', 'jane@demofinance.co.tz', 'Director', { platformAdmin: false }),
]

type State = { companies: typeof sampleCompanies; users: PlatformUser[] }
let state: State = { companies: sampleCompanies, users: initialUsers }
const listeners = new Set<() => void>()

/** Replaces the sample state and tells the pages. */
function setState(next: State) {
  state = next
  listeners.forEach((l) => l())
}

/** Lets a page listen for changes. */
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The Admins page's sample users (changes reset on refresh). */
export function usePlatformData() {
  const data = useSyncExternalStore(subscribe, () => state)
  return {
    ...data,
    setPlatformAdmin: (id: string, platformAdmin: boolean) =>
      setState({ ...state, users: state.users.map((u) => (u.id === id ? { ...u, platformAdmin } : u)) }),
  }
}

/** "First Last". */
export const fullName = (u: { firstName?: string | null; lastName?: string | null }) =>
  `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim()

// #endregion
