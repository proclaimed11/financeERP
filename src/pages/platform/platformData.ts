import { useSyncExternalStore } from 'react'

// UI ONLY: sample data for the platform (master) dashboard. Shapes follow the backend document
// (CompanyProfileResponse, UserResponse). Later these come from /api/v1/platform/...:
//   GET /companies, GET /companies/{id}, PATCH /companies/{id}/status,
//   GET /companies/{id}/users, PATCH /users/{id}/status, PATCH /users/{id}/platform-admin
// Changes made on the pages live in memory and reset on page refresh.

export type CompanyStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION'

export type PlatformCompany = {
  id: string
  companyId: string
  companyBusinessName: string
  companyEmail: string
  tinNumber: string
  companyPhoneNumber: string
  country: string
  region: string
  district: string
  companyCurrency: string
  registrationStatus: CompanyStatus
  emailVerifiedAt: string | null
  createdAt: string
}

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

export const STATUS_LABEL: Record<CompanyStatus, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  PENDING_VERIFICATION: 'Pending verification',
}
export const STATUS_COLOR: Record<CompanyStatus, string> = {
  ACTIVE: 'green',
  SUSPENDED: 'red',
  PENDING_VERIFICATION: 'yellow',
}

// the signed-in platform admin: the API refuses to let them change their own flag or deactivate themselves
export const ME_USER_ID = 'u-001'

const company = (
  id: string,
  companyBusinessName: string,
  companyEmail: string,
  region: string,
  district: string,
  registrationStatus: CompanyStatus,
  createdAt: string,
): PlatformCompany => ({
  id,
  companyId: `${companyBusinessName.slice(0, 3).toUpperCase()}${id.replace(/\D/g, '').padStart(9, '1')}`,
  companyBusinessName,
  companyEmail,
  tinNumber: `1${id.replace(/\D/g, '').padStart(8, '0')}`,
  companyPhoneNumber: `+2557000000${id.replace(/\D/g, '').slice(-2)}`,
  country: 'Tanzania',
  region,
  district,
  companyCurrency: 'TZS',
  registrationStatus,
  emailVerifiedAt: registrationStatus === 'PENDING_VERIFICATION' ? null : createdAt,
  createdAt,
})

const initialCompanies: PlatformCompany[] = [
  company('c-01', 'Platform Operations', 'ops@finerp.com', 'Dar es Salaam', 'Ilala', 'ACTIVE', '2026-01-05T08:00:00Z'),
  company('c-02', 'Demo Microfinance', 'info@demofinance.co.tz', 'Dar es Salaam', 'Kinondoni', 'ACTIVE', '2026-03-12T09:30:00Z'),
  company('c-03', 'Kilimo Microfinance', 'hello@kilimo.co.tz', 'Arusha', 'Arusha City', 'ACTIVE', '2026-05-20T11:15:00Z'),
  company('c-04', 'Pwani Credit Ltd', 'admin@pwanicredit.co.tz', 'Pwani', 'Kibaha', 'SUSPENDED', '2026-06-02T14:45:00Z'),
  company('c-05', 'Mwanza Lending Co', 'contact@mwanzalending.co.tz', 'Mwanza', 'Nyamagana', 'ACTIVE', '2026-08-18T10:00:00Z'),
  company('c-06', 'Dodoma Finance', 'finance@dodomafin.co.tz', 'Dodoma', 'Dodoma City', 'PENDING_VERIFICATION', '2026-11-28T16:20:00Z'),
  company('c-07', 'Mbeya Growth Fund', 'team@mbeyagrowth.co.tz', 'Mbeya', 'Mbeya City', 'ACTIVE', '2026-11-30T07:50:00Z'),
  company('c-08', 'Tanga Savings Group', 'office@tangasavings.co.tz', 'Tanga', 'Tanga City', 'PENDING_VERIFICATION', '2026-12-02T13:05:00Z'),
]

const user = (
  id: string,
  companyId: string,
  firstName: string,
  lastName: string,
  email: string,
  companyPosition: string,
  roleName: string,
  extra: Partial<PlatformUser> = {},
): PlatformUser => ({
  id,
  companyId,
  firstName,
  lastName,
  email,
  companyPosition,
  roleName,
  active: true,
  verified: true,
  platformAdmin: false,
  createdAt: '2026-06-01T08:00:00Z',
  ...extra,
})

const initialUsers: PlatformUser[] = [
  user('u-001', 'c-01', 'Platform', 'Admin', 'superadmin@finerp.com', 'Platform owner', 'Admin', { platformAdmin: true, createdAt: '2026-01-05T08:00:00Z' }),
  user('u-002', 'c-01', 'Grace', 'Mushi', 'grace@finerp.com', 'Support lead', 'Admin', { platformAdmin: true }),
  user('u-003', 'c-02', 'Jane', 'Doe', 'jane@demofinance.co.tz', 'Director', 'Admin'),
  user('u-004', 'c-02', 'John', 'Smith', 'john@demofinance.co.tz', 'Accountant', 'Accountant'),
  user('u-005', 'c-02', 'Amina', 'Said', 'amina@demofinance.co.tz', 'Loan officer', 'Loan Officer', { verified: false }),
  user('u-006', 'c-03', 'Peter', 'Massawe', 'peter@kilimo.co.tz', 'Managing director', 'Admin'),
  user('u-007', 'c-03', 'Neema', 'Kimaro', 'neema@kilimo.co.tz', 'Credit analyst', 'Loan Officer'),
  user('u-008', 'c-04', 'Hassan', 'Juma', 'hassan@pwanicredit.co.tz', 'Director', 'Admin', { active: false }),
  user('u-009', 'c-05', 'Rehema', 'Mollel', 'rehema@mwanzalending.co.tz', 'CEO', 'Admin'),
  user('u-010', 'c-05', 'Baraka', 'Mwita', 'baraka@mwanzalending.co.tz', 'Collections officer', 'Collections'),
  user('u-011', 'c-07', 'Joseph', 'Mwakyusa', 'joseph@mbeyagrowth.co.tz', 'Director', 'Admin', { createdAt: '2026-11-30T07:50:00Z' }),
]

/* ---------- a tiny in-memory store shared by the platform pages ---------- */

type State = { companies: PlatformCompany[]; users: PlatformUser[] }
let state: State = { companies: initialCompanies, users: initialUsers }
const listeners = new Set<() => void>()

function setState(next: State) {
  state = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePlatformData() {
  const data = useSyncExternalStore(subscribe, () => state)
  return {
    ...data,
    // suspending a company signs all its users out (on the real server)
    setCompanyStatus: (id: string, status: CompanyStatus) =>
      setState({
        ...state,
        companies: state.companies.map((c) => (c.id === id ? { ...c, registrationStatus: status } : c)),
      }),
    setUserActive: (id: string, active: boolean) =>
      setState({ ...state, users: state.users.map((u) => (u.id === id ? { ...u, active } : u)) }),
    setPlatformAdmin: (id: string, platformAdmin: boolean) =>
      setState({ ...state, users: state.users.map((u) => (u.id === id ? { ...u, platformAdmin } : u)) }),
  }
}

export const fullName = (u: PlatformUser) => `${u.firstName} ${u.lastName}`

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
