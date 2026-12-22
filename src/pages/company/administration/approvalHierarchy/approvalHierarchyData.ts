/**
 * ==========================================================================================
 *  APPROVAL HIERARCHY DATA: which actions need approval, grouped module → section → action, and the sample chains
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link APPROVAL_CATALOG}: every action that can need approval, from the system (never typed by a user), as
 *      module → section → action (e.g. Accounting & Finance → Invoices → Approve). A module's scope says who approves
 *      last: "platform" (company account matters, the platform admin always approves last) or "company" (private
 *      matters, the company's last level decides)
 *   2. {@link ApprovalOperation}: one action. live = the system runs this flow today; editable = the company can set
 *      its steps; money = a level can start from an amount; required = it can never be switched to "No approval"
 *   3. {@link ApprovalFlow} / {@link ApprovalLevel}: an action's chain: needs approval or not, and its levels in order
 *   4. {@link SAMPLE_FLOWS}: SAMPLE ONLY, the Users (role change, branch transfer), Accounting & Finance and Projects
 *      chains, until the backend supports them (docs/BACKEND_FINANCEERP_ISSUES.md). Account deactivation is real
 *      (company profile)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Catalog

/** Who approves last: the platform admin, or the company's own last level. */
export type ApprovalScope = 'platform' | 'company'

/** One action that can need approval. */
export type ApprovalOperation = {
  /** unique key, e.g. INVOICE_APPROVE */
  key: string
  /** the verb, e.g. "Approve" */
  label: string
  /** the system runs this flow today (false = sample) */
  live: boolean
  /** the company can set its steps (false = fixed, e.g. straight to the platform admin) */
  editable: boolean
  /** a level can start from an amount (TZS) */
  money: boolean
  /** can never be set to "No approval" */
  required: boolean
}

/** One section of a module (a kind of document), with its own icon and its actions. */
export type ApprovalSection = { key: string; label: string; icon: string; operations: ApprovalOperation[] }

/** One module, with who approves last and its sections. */
export type ApprovalModule = {
  key: string
  label: string
  icon: string
  scope: ApprovalScope
  /** not built yet: shown with a Planned badge */
  planned: boolean
  sections: ApprovalSection[]
}

/** A sample action: editable, not live, can be switched off. */
const sampleOp = (key: string, label: string, money = true): ApprovalOperation => ({
  key,
  label,
  live: false,
  editable: true,
  money,
  required: false,
})

/** Every action that can need approval, module → section → action. */
export const APPROVAL_CATALOG: ApprovalModule[] = [
  {
    key: 'company-account',
    label: 'Company account',
    icon: 'building-2',
    scope: 'platform',
    planned: false,
    sections: [
      {
        key: 'account',
        label: 'Account',
        icon: 'user-round-x',
        operations: [
          { key: 'ACCOUNT_DEACTIVATION', label: 'Deactivate', live: true, editable: true, money: false, required: true },
        ],
      },
      {
        key: 'details',
        label: 'Company details',
        icon: 'pen-line',
        operations: [{ key: 'PROFILE_UPDATE', label: 'Change', live: true, editable: false, money: false, required: true }],
      },
    ],
  },
  {
    key: 'users',
    label: 'Users',
    icon: 'users',
    scope: 'company',
    planned: false,
    sections: [
      { key: 'user-role', label: 'Role', icon: 'shield', operations: [sampleOp('USER_ROLE_CHANGE', 'Change', false)] },
      {
        key: 'user-transfer',
        label: 'Branch transfer',
        icon: 'arrow-left-right',
        operations: [sampleOp('USER_BRANCH_MOVE', 'Move', false)],
      },
    ],
  },
  {
    key: 'finance',
    label: 'Accounting & Finance',
    icon: 'wallet',
    scope: 'company',
    planned: false,
    sections: [
      {
        key: 'invoices',
        label: 'Invoices',
        icon: 'file-text',
        operations: [
          sampleOp('INVOICE_CREATE', 'Create'),
          sampleOp('INVOICE_APPROVE', 'Approve'),
          sampleOp('INVOICE_DELETE', 'Delete'),
        ],
      },
      {
        key: 'bills',
        label: 'Bills',
        icon: 'banknote',
        operations: [sampleOp('BILL_CREATE', 'Create'), sampleOp('BILL_APPROVE', 'Approve'), sampleOp('BILL_DELETE', 'Delete')],
      },
      {
        key: 'supplier-payments',
        label: 'Supplier payments',
        icon: 'hand-coins',
        operations: [sampleOp('PAYMENT_CREATE', 'Create'), sampleOp('PAYMENT_RELEASE', 'Release')],
      },
      {
        key: 'journals',
        label: 'Journal entries',
        icon: 'book',
        operations: [sampleOp('JOURNAL_POST', 'Post'), sampleOp('JOURNAL_REVERSE', 'Reverse')],
      },
    ],
  },
  {
    key: 'projects',
    label: 'Projects',
    // the sidebar will use folder-kanban once it is added to appIcon.tsx
    icon: 'clipboard',
    scope: 'company',
    planned: true,
    sections: [
      {
        key: 'projects',
        label: 'Projects',
        icon: 'flag',
        operations: [sampleOp('PROJECT_CREATE', 'Create', false), sampleOp('PROJECT_CLOSE', 'Close', false)],
      },
      { key: 'budgets', label: 'Project budgets', icon: 'calculator', operations: [sampleOp('BUDGET_CHANGE', 'Change')] },
    ],
  },
]

/** One action with where it sits (module and section), for lookups. */
export type CatalogEntry = { module: ApprovalModule; section: ApprovalSection; op: ApprovalOperation }

/** Every action, flat, in catalog order. */
export const CATALOG_ENTRIES: CatalogEntry[] = APPROVAL_CATALOG.flatMap((module) =>
  module.sections.flatMap((section) => section.operations.map((op) => ({ module, section, op }))),
)

/** The most steps the backend allows for account deactivation (PUT /profile/approval-hierarchy). */
export const LIVE_MAX_LEVELS = 2

/** The key of the one action whose chain the backend stores today. */
export const LIVE_KEY = 'ACCOUNT_DEACTIVATION'

// #endregion

// #region Shapes

/** One level of a chain: who approves at this step. */
export type ApprovalLevel = {
  id: string
  /** 1 = asked first */
  levelNo: number
  levelName: string
  /** a role name: Head Branch roles for platform actions; any company role (custom too) for company ones */
  requiredRole: string
  /** a skipped level is kept but not asked */
  isActive: boolean
  /** money actions: asked only from this amount up (TZS); null = always */
  minAmount: number | null
}

/** An action's chain: whether it needs approval, and its levels. */
export type ApprovalFlow = { needsApproval: boolean; levels: ApprovalLevel[] }

// #endregion

// #region Sample data

/** A sample level. */
const lvl = (
  id: string,
  levelNo: number,
  levelName: string,
  requiredRole: string,
  minAmount: number | null = null,
): ApprovalLevel => ({
  id,
  levelNo,
  levelName,
  requiredRole,
  isActive: true,
  minAmount,
})

/** SAMPLE ONLY: the company-only chains, by action key. An action not listed needs no approval. */
export const SAMPLE_FLOWS: Record<string, ApprovalFlow> = {
  // whoever asks never approves their own step: a Manager's request starts at Admin, an Admin's applies at once
  USER_ROLE_CHANGE: { needsApproval: true, levels: [lvl('ur-1', 1, 'Review', 'Manager'), lvl('ur-2', 2, 'Approve', 'Admin')] },
  // a transfer: Head Branch approves it, then the receiving branch acknowledges the person's arrival
  USER_BRANCH_MOVE: {
    needsApproval: true,
    levels: [
      lvl('ub-1', 1, 'Head Branch review', 'Manager'),
      lvl('ub-2', 2, 'Head Branch approval', 'Admin'),
      lvl('ub-3', 3, 'New branch acknowledges', 'Manager'),
      lvl('ub-4', 4, 'New branch confirms arrival', 'Admin'),
    ],
  },
  INVOICE_APPROVE: {
    needsApproval: true,
    levels: [
      lvl('ia-1', 1, 'Check', 'Accountant'),
      lvl('ia-2', 2, 'Review', 'Finance Manager', 5_000_000),
      lvl('ia-3', 3, 'Large invoices', 'Admin', 10_000_000),
    ],
  },
  INVOICE_DELETE: {
    needsApproval: true,
    levels: [lvl('id-1', 1, 'Confirm', 'Finance Manager'), lvl('id-2', 2, 'Final', 'Admin')],
  },
  BILL_APPROVE: { needsApproval: true, levels: [lvl('ba-1', 1, 'Check', 'Accountant'), lvl('ba-2', 2, 'Approve', 'Manager')] },
  BILL_DELETE: { needsApproval: true, levels: [lvl('bd-1', 1, 'Confirm', 'Finance Manager')] },
  PAYMENT_RELEASE: {
    needsApproval: true,
    levels: [lvl('pr-1', 1, 'Prepare', 'Finance Manager'), lvl('pr-2', 2, 'Release', 'Admin', 20_000_000)],
  },
  JOURNAL_REVERSE: { needsApproval: true, levels: [lvl('jr-1', 1, 'Approve', 'Finance Manager')] },
  BUDGET_CHANGE: {
    needsApproval: true,
    levels: [lvl('bc-1', 1, 'Review', 'Project Manager'), lvl('bc-2', 2, 'Approve', 'Admin', 50_000_000)],
  },
}

// #endregion
