/**
 * ==========================================================================================
 *  APPROVAL HIERARCHY DATA: the server's actions as module → section → action, and levels to and from the API
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link buildCatalog}: turns the server's action list (api/approvalChains.ts) into modules → sections →
 *      actions. An action the platform admin must approve goes in the "platform" tab, the rest in "company"
 *   2. {@link ApprovalOperation}: one action. editable = the Head Admin can set its levels; system = role change and
 *      branch transfer, whose chains are fixed (users/roleChangeFlows.ts) and shown read-only
 *   3. {@link approverOptions}: who can approve a level: Head roles (head office), Branch roles (the request's own
 *      branch) and the company's custom roles
 *   4. {@link toFlow}: a saved chain → the page's levels; {@link toLevelBody}: a level → what the save sends
 *   5. {@link SAMPLE_FLOWS}: SAMPLE ONLY. Accounting actions ({@link SAMPLE_MODULES}) are shown with sample chains and
 *      are never sent to the API (or tested) until the accounting modules are built
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ActionChain, ApprovalAction, ChainLevel, ChainLevelBody } from '../../../../api/approvalChains'

// #region Catalog

/** Who approves last: the platform admin, or the company's own last level. */
export type ApprovalScope = 'platform' | 'company'

/** One action that can need approval. */
export type ApprovalOperation = {
  /** the server's action key, e.g. INVOICE_APPROVE */
  key: string
  /** the verb, e.g. "Approve" */
  label: string
  /** the Head Admin can set its levels */
  editable: boolean
  /** a level can start from an amount (TZS) */
  money: boolean
  /** can never be set to "No approval" (platform actions) */
  required: boolean
  /** the chain is set by the system's rules (users/roleChangeFlows.ts): shown read-only */
  system?: boolean
  /** SAMPLE ONLY: the feature is not built yet, so its chain stays in this browser tab and is never saved */
  sample?: boolean
}

/** One section of a module (a kind of document), with its own icon and its actions. */
export type ApprovalSection = { key: string; label: string; icon: string; operations: ApprovalOperation[] }

/** One module, with who approves last and its sections. */
export type ApprovalModule = { key: string; label: string; icon: string; scope: ApprovalScope; sections: ApprovalSection[] }

/** One action with where it sits (module and section), for lookups. */
export type CatalogEntry = { module: ApprovalModule; section: ApprovalSection; op: ApprovalOperation }

/** The actions whose chains are fixed by the system (the agreed role-change and transfer rules). */
const SYSTEM_ACTIONS = new Set(['USER_ROLE_CHANGE', 'USER_BRANCH_MOVE'])

/** Modules whose features are not built yet: their actions are sample data only (never saved, never tested). */
const SAMPLE_MODULES = new Set(['FINANCE'])

/** The most levels a chain may have (the backend refuses more). */
export const MAX_LEVELS = 5

/** An icon per module the server sends; anything new gets a plain one. */
const MODULE_ICONS: Record<string, string> = { COMPANY_ACCOUNT: 'building-2', FINANCE: 'wallet' }

/** An icon per section the server sends; anything new gets a plain one. */
const SECTION_ICONS: Record<string, string> = {
  ACCOUNT: 'user-round-x',
  USERS: 'users',
  INVOICES: 'file-text',
  BILLS: 'banknote',
  PAYMENTS: 'hand-coins',
  JOURNALS: 'book',
  PROJECTS: 'flag',
}

/** The server's flat list → modules → sections → actions, split by who approves last, in the server's order. */
export function buildCatalog(actions: ApprovalAction[]): ApprovalModule[] {
  const modules: ApprovalModule[] = []
  for (const a of actions) {
    const scope: ApprovalScope = a.platformApproval ? 'platform' : 'company'
    let m = modules.find((x) => x.key === `${scope}:${a.module}`)
    if (!m) {
      m = { key: `${scope}:${a.module}`, label: a.moduleLabel, icon: MODULE_ICONS[a.module] ?? 'layers', scope, sections: [] }
      modules.push(m)
    }
    let s = m.sections.find((x) => x.key === a.section)
    if (!s) {
      s = { key: a.section, label: a.sectionLabel, icon: SECTION_ICONS[a.section] ?? 'list', operations: [] }
      m.sections.push(s)
    }
    const system = SYSTEM_ACTIONS.has(a.action)
    s.operations.push({
      key: a.action,
      label: a.actionLabel,
      editable: !system,
      money: a.money,
      required: system || a.platformApproval,
      system,
      sample: SAMPLE_MODULES.has(a.module),
    })
  }
  return modules
}

/** Every action, flat, in catalog order. */
export const entriesOf = (modules: ApprovalModule[]): CatalogEntry[] =>
  modules.flatMap((module) => module.sections.flatMap((section) => section.operations.map((op) => ({ module, section, op }))))

// #endregion

// #region Levels

/** One level of a chain, as the page shows it. */
export type ApprovalLevel = {
  id: string
  /** 1 = asked first */
  levelNo: number
  levelName: string
  /** who approves, as shown (e.g. "Head Admin", "Branch Manager", "Supervisor") */
  approver: string
  /** money actions: asked only from this amount up (TZS); null = always */
  minAmount: number | null
  /** what is sent back on save */
  roleCode: string | null
  customRoleName: string | null
  where: 'SAME_BRANCH' | 'HEAD_BRANCH'
  /** a level pinned to one branch keeps it */
  branchId: string | null
  branchName: string | null
}

/** An action's chain: whether it needs approval, its levels, and whether a change waits for the platform admin. */
export type ApprovalFlow = { needsApproval: boolean; levels: ApprovalLevel[]; pending: boolean }

/** A role code as a word: ADMIN → Admin. */
const codeWord = (code: string) => code.charAt(0) + code.slice(1).toLowerCase()

/** Who approves a saved level, as shown: "Head Admin", "Branch Manager", or a custom role's name. */
function approverOf(l: ChainLevel): string {
  if (l.roleCode) return `${l.where === 'HEAD_BRANCH' ? 'Head' : 'Branch'} ${codeWord(l.roleCode)}`
  return l.customRoleName ?? l.label ?? 'Unknown role'
}

/** A saved chain → the page's flow. The platform admin's own level is left out: the page always shows it last. */
export function toFlow(chain: ActionChain | undefined): ApprovalFlow {
  if (!chain) return { needsApproval: false, levels: [], pending: false }
  const levels = chain.levels
    .filter((l) => !l.platform)
    .sort((a, b) => a.levelNo - b.levelNo)
    .map(
      (l, i): ApprovalLevel => ({
        id: `${chain.action}-${i}`,
        levelNo: i + 1,
        levelName: l.levelName || `Step ${i + 1}`,
        approver: approverOf(l),
        minAmount: l.minAmount ?? null,
        roleCode: l.roleCode ?? null,
        customRoleName: l.customRoleName ?? null,
        where: l.where === 'HEAD_BRANCH' ? 'HEAD_BRANCH' : 'SAME_BRANCH',
        branchId: l.branchId ?? null,
        branchName: l.branchName ?? null,
      }),
    )
  return { needsApproval: chain.needsApproval, levels, pending: !!chain.pending }
}

/** A level → what the save sends (exactly one of roleCode or customRoleName). */
export function toLevelBody(l: ApprovalLevel, money: boolean): ChainLevelBody {
  return {
    levelName: l.levelName,
    ...(l.roleCode ? { roleCode: l.roleCode } : { customRoleName: l.customRoleName ?? l.approver }),
    where: l.where,
    minAmount: money ? l.minAmount : null,
    ...(l.branchId ? { branchId: l.branchId } : {}),
  }
}

// #endregion

// #region Sample data

/** A sample level, approved by a system role. */
const lvl = (
  id: string,
  levelNo: number,
  levelName: string,
  roleCode: 'ADMIN' | 'MANAGER' | 'ACCOUNTANT',
  where: 'SAME_BRANCH' | 'HEAD_BRANCH',
  minAmount: number | null = null,
): ApprovalLevel => ({
  id,
  levelNo,
  levelName,
  approver: `${where === 'HEAD_BRANCH' ? 'Head' : 'Branch'} ${codeWord(roleCode)}`,
  minAmount,
  roleCode,
  customRoleName: null,
  where,
  branchId: null,
  branchName: null,
})

/** SAMPLE ONLY: the accounting chains, by the server's action key. An action not listed needs no approval. */
export const SAMPLE_FLOWS: Record<string, ApprovalFlow> = {
  INVOICE_APPROVE: {
    needsApproval: true,
    pending: false,
    levels: [
      lvl('ia-1', 1, 'Check', 'ACCOUNTANT', 'SAME_BRANCH'),
      lvl('ia-2', 2, 'Review', 'MANAGER', 'SAME_BRANCH', 5_000_000),
      lvl('ia-3', 3, 'Large invoices', 'ADMIN', 'HEAD_BRANCH', 10_000_000),
    ],
  },
  INVOICE_DELETE: {
    needsApproval: true,
    pending: false,
    levels: [lvl('id-1', 1, 'Confirm', 'MANAGER', 'SAME_BRANCH'), lvl('id-2', 2, 'Final', 'ADMIN', 'HEAD_BRANCH')],
  },
  BILL_APPROVE: {
    needsApproval: true,
    pending: false,
    levels: [lvl('ba-1', 1, 'Check', 'ACCOUNTANT', 'SAME_BRANCH'), lvl('ba-2', 2, 'Approve', 'MANAGER', 'SAME_BRANCH')],
  },
  PAYMENT_APPROVE: {
    needsApproval: true,
    pending: false,
    levels: [lvl('pa-1', 1, 'Prepare', 'MANAGER', 'SAME_BRANCH'), lvl('pa-2', 2, 'Release', 'ADMIN', 'HEAD_BRANCH', 20_000_000)],
  },
  JOURNAL_APPROVE: { needsApproval: true, pending: false, levels: [lvl('ja-1', 1, 'Approve', 'MANAGER', 'HEAD_BRANCH')] },
}

// #endregion

// #region Approvers

/** One choice in "Approved by". */
export type ApproverOption = {
  label: string
  roleCode: string | null
  customRoleName: string | null
  where: 'SAME_BRANCH' | 'HEAD_BRANCH'
}

/** The system roles: Head ones approve at head office, Branch ones in the request's own branch. */
const SYSTEM_APPROVERS: ApproverOption[] = (['ADMIN', 'MANAGER', 'ACCOUNTANT'] as const).flatMap((code) => [
  { label: `Head ${codeWord(code)}`, roleCode: code, customRoleName: null, where: 'HEAD_BRANCH' as const },
  { label: `Branch ${codeWord(code)}`, roleCode: code, customRoleName: null, where: 'SAME_BRANCH' as const },
])

/** Who can approve a level: the six system roles, then each custom role once (head office if it exists there). */
export function approverOptions(
  roles: { roleName: string; roleCode?: string | null; branchId?: string | null }[],
): ApproverOption[] {
  const custom = new Map<string, ApproverOption>()
  for (const r of roles) {
    if (r.roleCode) continue
    const where = r.branchId ? 'SAME_BRANCH' : 'HEAD_BRANCH'
    const had = custom.get(r.roleName)
    if (!had || where === 'HEAD_BRANCH')
      custom.set(r.roleName, { label: r.roleName, roleCode: null, customRoleName: r.roleName, where })
  }
  return [...SYSTEM_APPROVERS, ...[...custom.values()].sort((a, b) => a.label.localeCompare(b.label))]
}

// #endregion
