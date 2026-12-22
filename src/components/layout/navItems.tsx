/**
 * ==========================================================================================
 *  NAV ITEMS: the sidebar menu of the finance ERP, grouped into sections
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link navSections}: every menu section and its links (Overview, Accounting & Finance, Insights & Workspace, System, Platform).
 *      Module formula: each module (Finance today; Projects, Inventory, Procurement... later) is one group with the
 *      module's name, its "<Name> Overview" as the first link, then its own sections. The top group holds only the
 *      cross-module pages (Company / Branch Overview); Administration is shared by every module
 *   2. {@link MODULES}: the business modules (Finance live; Projects, Inventory... planned). A module's sections carry
 *      its key ({@link NavSection} module), so a plan can later switch a whole module on or off. All modules show
 *      together, since work crosses modules (e.g. a project's laptops: Projects + Inventory + Finance)
 *   3. {@link visibleSections}: keeps only the links the signed-in role may open; the first section is named
 *      "Company" for a Company's Head Branch users, "Business" for an Individual account (building icon both), and
 *      "My Branch" (branch diagram icon) for branch users ({@link NavSection} individualLabel / branchLabel / branchIcon)
 *   4. {@link getActiveKey}: finds which link to highlight for the current page
 *   5. {@link navItems}: the same links as one flat list, for quick lookups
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
// branchLabel / branchIcon: the section's name and icon for a branch user (or a Head Branch user switched into a branch)
// individualLabel: the section's name for an Individual account (no company)
// module: the business module the section belongs to (MODULES); none = shown for every module
export type NavSection = {
  label: string
  module?: string
  individualLabel?: string
  branchLabel?: string
  group: string
  icon?: string
  branchIcon?: string
  items: NavItem[]
}

// #endregion

// #region Modules

/** One business module: its icon (used on its overview link), live (it has pages) or planned (not built yet). */
export type AppModule = { key: string; name: string; icon: string; status: 'live' | 'planned' }

/** Every business module, in menu order. A plan will later decide which ones a company has. */
export const MODULES: AppModule[] = [
  { key: 'finance', name: 'Accounting & Finance', icon: 'wallet', status: 'live' },
  // planned: add each icon to appIcon.tsx when the module is built
  { key: 'projects', name: 'Projects', icon: 'folder-kanban', status: 'planned' },
  { key: 'inventory', name: 'Inventory', icon: 'package', status: 'planned' },
  { key: 'loans-savings', name: 'Loans & Savings', icon: 'piggy-bank', status: 'planned' },
  { key: 'procurement', name: 'Procurement', icon: 'shopping-cart', status: 'planned' },
]

// #endregion

// #region Menu

// the lending pages (applicants, loans, repayments, collections) are hidden from the menu; their code and routes stay
/** Every sidebar section, top to bottom. */
export const navSections: NavSection[] = [
  {
    label: 'Company', individualLabel: 'Business', branchLabel: 'My Branch', group: 'Overview', icon: 'building-2', branchIcon: 'diagram-flow-vertical',
    items: [
      // Head Branch of a Company only (rolesProvider.tsx); first, as the master view
      { key: 'company-overview', label: 'Company Overview', icon: 'network', path: '/company-overview', area: 'administration', page: 'company-overview' },
      // a branch's Admin only: their own branch
      { key: 'branch-overview', label: 'Branch Overview', icon: 'map-pin', path: '/branch-overview', area: 'administration', page: 'branch-overview' },
    ],
  },
  // ---- the Finance module: its overview first, then its sections ----
  {
    label: 'Finance Overview', group: 'Accounting & Finance', module: 'finance', icon: 'wallet',
    // a module's overview uses the module's own icon (MODULES)
    items: [{ key: 'dashboard', label: 'Finance Overview', icon: 'wallet', path: '/' }],
  },
  {
    label: 'General Ledger', group: 'Accounting & Finance', module: 'finance', icon: 'book',
    items: [
      { key: 'chart-of-accounts', label: 'Chart of Accounts', icon: 'list-ordered', path: '/chart-of-accounts', area: 'accounting', page: 'chart-of-accounts' },
      { key: 'gl-transactions', label: 'Ledger Transactions', icon: 'book', path: '/gl-transactions', area: 'accounting', page: 'gl-transactions' },
      { key: 'journal-entries', label: 'Journal Entries', icon: 'notebook-pen', path: '/journal-entries', area: 'accounting', page: 'journal-entries' },
      { key: 'trial-balance', label: 'Trial Balance', icon: 'scale', path: '/trial-balance', area: 'accounting', page: 'trial-balance' },
    ],
  },
  {
    label: 'Receivables', group: 'Accounting & Finance', module: 'finance', icon: 'banknote-arrow-down',
    items: [
      { key: 'customers', label: 'Customers', icon: 'users', path: '/customers', area: 'receivables', page: 'customers' },
      { key: 'invoices', label: 'Invoices', icon: 'file-text', path: '/invoices', area: 'receivables', page: 'invoices' },
      { key: 'receipts', label: 'Receipts', icon: 'banknote', path: '/receipts', area: 'receivables', page: 'receipts' },
    ],
  },
  {
    label: 'Payables', group: 'Accounting & Finance', module: 'finance', icon: 'banknote-arrow-up',
    items: [
      { key: 'suppliers', label: 'Suppliers', icon: 'building-2', path: '/suppliers', area: 'payables', page: 'suppliers' },
      { key: 'bills', label: 'Bills', icon: 'file-check', path: '/bills', area: 'payables', page: 'bills' },
      { key: 'supplier-payments', label: 'Supplier Payments', icon: 'send', path: '/supplier-payments', area: 'payables', page: 'supplier-payments' },
    ],
  },
  {
    label: 'Cash & Bank', group: 'Accounting & Finance', module: 'finance', icon: 'landmark',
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

/** The sections and links a role may see (named for a branch user or an Individual account); an empty section is dropped. */
export function visibleSections(
  can: (area?: string | null, action?: string, page?: string) => boolean,
  branchUser = false,
  individual = false,
): NavSection[] {
  return navSections
    .map((section) => ({
      ...section,
      label:
        branchUser && section.branchLabel
          ? section.branchLabel
          : individual && section.individualLabel
            ? section.individualLabel
            : section.label,
      icon: branchUser && section.branchIcon ? section.branchIcon : section.icon,
      items: section.items.filter((item) => can(item.area, 'view', item.page)),
    }))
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
