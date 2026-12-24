/**
 * ==========================================================================================
 *  ROLES DATA: the real permission groups, and the rule that maps them onto the app's areas and pages
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PERMISSION_GROUPS} / {@link REAL_ACTIONS}: the backend's permissions (e.g. USER_MANAGEMENT:READ),
 *      as rows and columns on the Roles page, each row under its sidebar section ({@link PERMISSION_SECTIONS})
 *   2. {@link Role}: one real role with the permissions it holds ("PAGE:ACTION" strings)
 *   3. {@link permitsReal}: answers "may these permissions do this action here?" for can() (rolesProvider.tsx);
 *      areas the backend has no permission for (loans, cash & bank, audit...) answer no, so only Admin sees them
 *   4. {@link MODULES}: the app's areas and pages; today only the demo seed (src/mock/seed.ts) still reads them
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Real permissions

/** The backend's actions, in column order, with the word shown on screen. */
export const REAL_ACTIONS = [
  { key: 'READ', label: 'View' },
  { key: 'CREATE', label: 'Create' },
  { key: 'UPDATE', label: 'Edit' },
  { key: 'APPROVE', label: 'Approve' },
  { key: 'DELETE', label: 'Delete' },
] as const

/** The sidebar sections, in sidebar order; the Roles grid groups its rows under them. */
export const PERMISSION_SECTIONS = ['Accounting', 'Insights & Workspace', 'Administration', 'Other'] as const

/** The backend's permission groups (the "page" column of the permissions table), in sidebar order. */
export const PERMISSION_GROUPS = [
  { page: 'DASHBOARD', section: 'Accounting', label: 'Accounting Dashboard', hint: 'Open the dashboard; each widget also needs its own area' },
  { page: 'GENERAL_LEDGER', section: 'Accounting', label: 'General Ledger', hint: 'Chart of accounts, journals, ledger, trial balance' },
  { page: 'ACCOUNTS_RECEIVABLE', section: 'Accounting', label: 'Receivables', hint: 'Customers, invoices, receipts' },
  { page: 'ACCOUNTS_PAYABLE', section: 'Accounting', label: 'Payables', hint: 'Suppliers, bills, supplier payments' },
  { page: 'REPORTS', section: 'Insights & Workspace', label: 'Reports', hint: 'Financial reports' },
  { page: 'USER_MANAGEMENT', section: 'Administration', label: 'Users', hint: 'Invite and manage staff accounts' },
  { page: 'ROLE_MANAGEMENT', section: 'Administration', label: 'Roles', hint: 'Create roles and choose their permissions' },
  { page: 'COMPANY_PROFILE', section: 'Administration', label: 'Company Profile', hint: 'The company details' },
  { page: 'SUBSCRIPTION', section: 'Administration', label: 'Subscription', hint: 'The plan and its payment' },
]

/** A group's sidebar section; a group the backend adds later goes under "Other" until it is placed. */
export const sectionOf = (page: string) => PERMISSION_GROUPS.find((g) => g.page === page)?.section ?? 'Other'

/** A group's name on screen; an unknown one is tidied up (NEW_THING -> New Thing). */
export const groupLabel = (page: string) =>
  PERMISSION_GROUPS.find((g) => g.page === page)?.label ??
  page.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/** An action's word on screen (READ -> View). */
export const realActionLabel = (key: string) => REAL_ACTIONS.find((a) => a.key === key)?.label ?? key

/** One real role (GET /api/v1/roles) with its permissions as "PAGE:ACTION" strings. */
export type Role = {
  id: string
  name: string
  /** the fixed role key (ADMIN / MANAGER / ACCOUNTANT); null for a custom role */
  code: string | null
  description: string
  /** a built-in role (Admin): it cannot be renamed or deleted, and its permissions stay as they are */
  system: boolean
  permissions: string[]
  created: string
  /** the branch it belongs to; null = head office */
  branchId: string | null
  /** the branch name, or "Head Branch" */
  branch: string
}

/** The app's action words, mapped to the backend's. */
const VERB: Record<string, string> = { view: 'READ', create: 'CREATE', edit: 'UPDATE', approve: 'APPROVE', delete: 'DELETE' }

/** App areas that match one backend group. */
const AREA_GROUP: Record<string, string> = {
  accounting: 'GENERAL_LEDGER',
  receivables: 'ACCOUNTS_RECEIVABLE',
  payables: 'ACCOUNTS_PAYABLE',
  reports: 'REPORTS',
}

/** Administration pages that match one backend group (the others are Admin only). */
const ADMIN_GROUP: Record<string, string> = {
  users: 'USER_MANAGEMENT',
  roles: 'ROLE_MANAGEMENT',
  'company-profile': 'COMPANY_PROFILE',
  subscription: 'SUBSCRIPTION',
}

/** Dashboard widgets: each one follows the area its figures come from. */
const WIDGET_GROUP: Record<string, string> = {
  cash: 'GENERAL_LEDGER',
  profit: 'GENERAL_LEDGER',
  trend: 'GENERAL_LEDGER',
  expenses: 'GENERAL_LEDGER',
  'draft-journals': 'GENERAL_LEDGER',
  receivables: 'ACCOUNTS_RECEIVABLE',
  'ar-aging': 'ACCOUNTS_RECEIVABLE',
  'overdue-invoices': 'ACCOUNTS_RECEIVABLE',
  payables: 'ACCOUNTS_PAYABLE',
  'ap-aging': 'ACCOUNTS_PAYABLE',
  'bills-to-approve': 'ACCOUNTS_PAYABLE',
}

/**
 * The one rule behind can() for every role except Admin. Without a page it asks "anywhere in the area".
 * Anything with no backend permission (loans, cash & bank, noticeboard posts, audit...) answers false.
 */
export function permitsReal(granted: Set<string>, area: string, action: string, page?: string): boolean {
  const verb = VERB[action]
  if (!verb) return false
  const has = (group: string, v = verb) => granted.has(`${group}:${v}`)

  if (area === 'dashboard') {
    if (!has('DASHBOARD', 'READ')) return false
    if (!page) return true
    const group = WIDGET_GROUP[page]
    return !!group && has(group, 'READ')
  }
  if (area === 'administration') {
    if (page) return !!ADMIN_GROUP[page] && has(ADMIN_GROUP[page])
    return Object.values(ADMIN_GROUP).some((g) => has(g))
  }
  const group = AREA_GROUP[area]
  return !!group && has(group)
}

// #endregion

// #region App areas (read by the demo seed)

/** What a dashboard item is (a stat card, a chart or a list). */
export type PageKind = 'stat' | 'chart' | 'list'

// a page inside an area, with the actions that make sense for it
export type PageDef = { key: string; label: string; actions: string[]; kind?: PageKind }

// an area of the system. Areas with pages can be given out page by page
export type Module = { key: string; label: string; actions: string[]; pages?: PageDef[]; unit?: 'pages' | 'widgets' }


/** The demo actions, in order. */
const ACTIONS = ['view', 'create', 'edit', 'approve', 'delete', 'change-hierarchy']

// keeps actions in the order of ACTIONS, so saved data is always tidy
const order = (list: string[]) => ACTIONS.filter((k) => list.includes(k))

// the area's own actions are the actions of its pages put together
function areaWithPages(key: string, label: string, pages: PageDef[], unit?: Module['unit']): Module {
  return { key, label, pages, unit, actions: order(pages.flatMap((p) => p.actions)) }
}

// the areas of the system a role can touch, they follow the sidebar
// (Notifications is left out on purpose, it is open to every role; so is reading the Noticeboard)
export const MODULES: Module[] = [
  // the dashboard is open to everyone, this decides which widgets each role sees on it
    areaWithPages(
    'dashboard',
    'Dashboard',
    [
      { key: 'cash', label: 'Cash & bank balance', actions: ['view'], kind: 'stat' },
      { key: 'receivables', label: 'Receivables (owed to us, overdue)', actions: ['view'], kind: 'stat' },
      { key: 'payables', label: 'Payables (we owe, bills due)', actions: ['view'], kind: 'stat' },
      { key: 'profit', label: 'Revenue, expenses and net profit', actions: ['view'], kind: 'stat' },
      { key: 'trend', label: 'Income vs expenses', actions: ['view'], kind: 'chart' },
      { key: 'ar-aging', label: 'Receivables aging', actions: ['view'], kind: 'chart' },
      { key: 'ap-aging', label: 'Payables aging', actions: ['view'], kind: 'chart' },
      { key: 'expenses', label: 'Expenses by category', actions: ['view'], kind: 'chart' },
      { key: 'overdue-invoices', label: 'Overdue invoices', actions: ['view'], kind: 'list' },
      { key: 'bills-to-approve', label: 'Bills to approve', actions: ['view'], kind: 'list' },
      { key: 'draft-journals', label: 'Unposted journals', actions: ['view'], kind: 'list' },
    ],
    'widgets',
  ),
  areaWithPages('accounting', 'General Ledger', [
    { key: 'chart-of-accounts', label: 'Chart of Accounts', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'gl-transactions', label: 'Ledger Transactions', actions: ['view', 'create'] },
    { key: 'journal-entries', label: 'Journal Entries', actions: ['view', 'create', 'edit', 'approve'] },
    { key: 'trial-balance', label: 'Trial Balance', actions: ['view'] },
  ]),
  areaWithPages('receivables', 'Receivables', [
    { key: 'customers', label: 'Customers', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'invoices', label: 'Invoices', actions: ['view', 'create', 'edit', 'approve', 'delete'] },
    { key: 'receipts', label: 'Receipts', actions: ['view', 'create'] },
  ]),
  areaWithPages('payables', 'Payables', [
    { key: 'suppliers', label: 'Suppliers', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'bills', label: 'Bills', actions: ['view', 'create', 'edit', 'approve', 'delete'] },
    { key: 'supplier-payments', label: 'Supplier Payments', actions: ['view', 'create', 'approve'] },
  ]),
  areaWithPages('cash-bank', 'Cash & Bank', [
    { key: 'bank-accounts', label: 'Bank Accounts', actions: ['view', 'create', 'edit'] },
    { key: 'reconciliation', label: 'Reconciliation', actions: ['view', 'create'] },
  ]),
  // one page only, so there is nothing to split
  { key: 'reports', label: 'Reports', actions: ['view'] },
  // everyone can read the Noticeboard & Events page; this decides who may post, change or remove items on it
  { key: 'events', label: 'Noticeboard & Events', actions: ['create', 'edit', 'delete'] },
  // lending areas: hidden from the menu, kept because the sample roles in seed.ts still use them
  areaWithPages('applicants', 'Applicants', [
    { key: 'applicants', label: 'Applicants', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'kyc-review', label: 'KYC Review', actions: ['view', 'approve'] },
  ]),
  areaWithPages('loans', 'Loans and approvals', [
    { key: 'applications', label: 'Applications', actions: ['view', 'create', 'edit', 'delete', 'change-hierarchy'] },
    { key: 'approvals', label: 'Approvals', actions: ['view', 'approve'] },
    { key: 'contracts', label: 'Contracts', actions: ['view', 'create', 'edit'] },
     { key: 'securities', label: 'Collateral & Guarantors', actions: ['view', 'edit'] },
    { key: 'disbursements', label: 'Disbursements', actions: ['view', 'create'] },
    { key: 'loans', label: 'Loans', actions: ['view'] },
  ]),
  areaWithPages('repayments', 'Repayments', [
    { key: 'payments', label: 'Payments', actions: ['view', 'create'] },
    { key: 'penalties', label: 'Penalties & Grace', actions: ['view', 'create', 'edit'] },
  ]),
  areaWithPages('collections', 'Collections', [
    { key: 'collection-cases', label: 'Collection Cases', actions: ['view', 'create', 'edit'] },
    { key: 'recovery-cases', label: 'Recovery Cases', actions: ['view', 'create', 'edit'] },
    { key: 'npl', label: 'NPL & Write-offs', actions: ['view', 'edit', 'delete'] },
  ]),
  areaWithPages('administration', 'Administration', [
    { key: 'users', label: 'Users', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'roles', label: 'Roles', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'approval-hierarchy', label: 'Approval Hierarchy', actions: ['view', 'create', 'edit', 'delete'] },
    { key: 'company-profile', label: 'Company Profile', actions: ['view', 'edit'] },
    { key: 'subscription', label: 'Subscription', actions: ['view', 'edit'] },
    { key: 'security', label: 'Security Settings', actions: ['view', 'edit'] },
    { key: 'theme-settings', label: 'Theme Settings', actions: ['view', 'edit'] },
    { key: 'audit', label: 'Audit Log', actions: ['view'] },
  ]),
]

// #endregion
