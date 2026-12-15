/**
 * ==========================================================================================
 *  NAV ITEMS: the sidebar menu of the finance ERP, grouped into sections
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link navSections}: every menu section and its links (Overview, Accounting, Insights & Workspace, System, Platform)
 *   2. {@link visibleSections}: keeps only the links the signed-in role may open
 *   3. {@link getActiveKey}: finds which link to highlight for the current page
 *   4. {@link navItems}: the same links as one flat list, for quick lookups
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Types

/** One link in the sidebar. */
export type NavItem = {
  key: string
  label: string
  icon: string
  path: string
  /** a MODULES key from rolesData.ts. No area = every role can see it */
  area?: string
  /** a page key inside that area, so a role can be given some pages of an area and not others */
  page?: string
}
// icon: shown on the section's own row when it folds (the main nav); its links then show no icon (the sub navs).
// group: the small grey label above a run of sections (Overview, Accounting...), never the same word as a nav
export type NavSection = { label: string; group: string; icon?: string; items: NavItem[] }

// #endregion

// #region Menu

// the lending pages (applicants, loans, repayments, collections) are hidden from the menu; their code and routes stay
/** Every sidebar section, top to bottom. */
export const navSections: NavSection[] = [
  {
    label: 'Main', group: 'Overview', icon: 'layout-dashboard',
    items: [
      // Head Branch of a Company only (rolesProvider.tsx); first, as the master view
      { key: 'branch-overview', label: 'Branch Overview', icon: 'network', path: '/branch-overview', area: 'administration', page: 'branch-overview' },
      { key: 'dashboard', label: 'Finance Overview', icon: 'monitor', path: '/' },
    ],
  },
  {
    label: 'General Ledger', group: 'Accounting', icon: 'book',
    items: [
      { key: 'chart-of-accounts', label: 'Chart of Accounts', icon: 'list-ordered', path: '/chart-of-accounts', area: 'accounting', page: 'chart-of-accounts' },
      { key: 'gl-transactions', label: 'Ledger Transactions', icon: 'book', path: '/gl-transactions', area: 'accounting', page: 'gl-transactions' },
      { key: 'journal-entries', label: 'Journal Entries', icon: 'notebook-pen', path: '/journal-entries', area: 'accounting', page: 'journal-entries' },
      { key: 'trial-balance', label: 'Trial Balance', icon: 'scale', path: '/trial-balance', area: 'accounting', page: 'trial-balance' },
    ],
  },
  {
    label: 'Receivables', group: 'Accounting', icon: 'banknote-arrow-down',
    items: [
      { key: 'customers', label: 'Customers', icon: 'users', path: '/customers', area: 'receivables', page: 'customers' },
      { key: 'invoices', label: 'Invoices', icon: 'file-text', path: '/invoices', area: 'receivables', page: 'invoices' },
      { key: 'receipts', label: 'Receipts', icon: 'banknote', path: '/receipts', area: 'receivables', page: 'receipts' },
    ],
  },
  {
    label: 'Payables', group: 'Accounting', icon: 'banknote-arrow-up',
    items: [
      { key: 'suppliers', label: 'Suppliers', icon: 'building-2', path: '/suppliers', area: 'payables', page: 'suppliers' },
      { key: 'bills', label: 'Bills', icon: 'file-check', path: '/bills', area: 'payables', page: 'bills' },
      { key: 'supplier-payments', label: 'Supplier Payments', icon: 'send', path: '/supplier-payments', area: 'payables', page: 'supplier-payments' },
    ],
  },
  {
    label: 'Cash & Bank', group: 'Accounting', icon: 'landmark',
    items: [
      { key: 'bank-accounts', label: 'Bank Accounts', icon: 'landmark', path: '/bank-accounts', area: 'cash-bank', page: 'bank-accounts' },
      { key: 'reconciliation', label: 'Reconciliation', icon: 'arrow-left-right', path: '/reconciliation', area: 'cash-bank', page: 'reconciliation' },
    ],
  },
  {
    label: 'Reports', group: 'Insights & Workspace', icon: 'file-chart-column',
    // one page only, so no page key
    items: [{ key: 'reports', label: 'Reports', icon: 'file-chart-column', path: '/reports', area: 'reports' }],
  },
  {
    // its own one-link section, so it shows as a plain link like Reports (2+ links would make a folding menu).
    // No area on purpose: everyone can read it; who may post is the 'events' area in rolesData.ts
    label: 'Noticeboard & Events', group: 'Insights & Workspace',
    items: [{ key: 'events', label: 'Noticeboard & Events', icon: 'calendar-days', path: '/events' }],
  },
  {
    label: 'Administration', group: 'System', icon: 'settings',
    items: [
      { key: 'users', label: 'Users', icon: 'circle-user-round', path: '/users', area: 'administration', page: 'users' },
      // deciders (Head Branch Admin / Manager), and branch users who sent a request (rolesProvider.tsx)
      { key: 'requests', label: 'Requests', icon: 'hourglass', path: '/requests', area: 'administration', page: 'requests' },
      { key: 'roles', label: 'Roles', icon: 'key-round', path: '/roles', area: 'administration', page: 'roles' },
      { key: 'approval-hierarchy', label: 'Approval Hierarchy', icon: 'network', path: '/approval-hierarchy', area: 'administration', page: 'approval-hierarchy' },
      // Companies only: hidden for Individual accounts (rolesProvider.tsx)
      { key: 'branches', label: 'Branches', icon: 'map-pin', path: '/branches', area: 'administration', page: 'branches' },
      { key: 'company-profile', label: 'Company Profile', icon: 'building-2', path: '/company-profile', area: 'administration', page: 'company-profile' },
      { key: 'subscription', label: 'Subscription', icon: 'credit-card', path: '/subscription', area: 'administration', page: 'subscription' },
      { key: 'security', label: 'Security Settings', icon: 'lock-keyhole', path: '/security', area: 'administration', page: 'security' },
      // no area on purpose: notifications stay open to every role for now
      { key: 'notifications', label: 'Notifications', icon: 'bell', path: '/notifications' },
      { key: 'theme-settings', label: 'Theme Settings', icon: 'palette', path: '/theme-settings', area: 'administration', page: 'theme-settings' },
      { key: 'audit', label: 'Audit Log', icon: 'history', path: '/audit', area: 'administration', page: 'audit' },
    ],
  },
  {
    // the master dashboard across all companies. area 'platform' has no role permission, so for now only the
    // Admin role sees it (Admin passes every check); later it follows the user's platform-admin flag
    label: 'Platform', group: 'Master', icon: 'landmark',
    items: [
      { key: 'platform-overview', label: 'Overview', icon: 'gauge', path: '/platform', area: 'platform' },
      { key: 'platform-companies', label: 'Companies', icon: 'building-2', path: '/platform/companies', area: 'platform' },
      { key: 'platform-change-requests', label: 'Change Requests', icon: 'file-check', path: '/platform/change-requests', area: 'platform' },
      { key: 'platform-subscriptions', label: 'Subscriptions', icon: 'credit-card', path: '/platform/subscriptions', area: 'platform' },
      { key: 'platform-plans', label: 'Plans', icon: 'banknote', path: '/platform/plans', area: 'platform' },
      { key: 'platform-admins', label: 'Platform Admins', icon: 'shield', path: '/platform/admins', area: 'platform' },
    ],
  },
]

// #endregion

// #region Lookups

/** The sections and links a role may see; a section with no visible link is dropped. */
export function visibleSections(
  can: (area?: string | null, action?: string, page?: string) => boolean,
): NavSection[] {
  return navSections
    .map((section) => ({ ...section, items: section.items.filter((item) => can(item.area, 'view', item.page)) }))
    .filter((section) => section.items.length > 0)
}

/** Finds the link whose path matches, including sub-routes like /invoices/new. */
export function getActiveKey(pathname: string): string {
  const match = navItems
    .filter((i) => (i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(`${i.path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0]
  return match?.key ?? ''
}

/** Flat list, handy for looking up a link by key or path. */
export const navItems: NavItem[] = navSections.flatMap((s) => s.items)

// #endregion
