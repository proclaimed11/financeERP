/**
 * ==========================================================================================
 *  BRANCH SCOPE: the branch a Head Branch user has switched into (POST /auth/switch-branch)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link branchSwitchAsk}.ask: picking a branch (top-bar switcher, Company Dashboard, branch profile) first opens
 *      the confirmation pop-up (switchBranchDialog.tsx, read with {@link useBranchSwitchAsk})
 *   2. {@link useBranchSwitcher}: once confirmed, the server switches the session (authContext switchBranch): the
 *      user's branch, data and permissions become that branch's. An Admin or Manager lands on Branch Dashboard;
 *      switching back lands on Company Dashboard; everyone else on Accounting Dashboard
 *   3. {@link useBranchScope}: the switched branch, read from the signed-in user (activeBranchId from GET /users/me),
 *      so it survives a page refresh; null = not switched. A new sign-in starts at Head Branch
 *   4. {@link useBranchSwitching}: the switch in progress (where it goes, and whether it has moved there); the page
 *      guards wait instead of showing the 403 page, because the user changes before the new page is shown. It ends
 *      only once the new page's address is really on screen ({@link endBranchSwitch}, called by the watcher in
 *      switchBranchDialog.tsx); the router shows a new page a moment later than other changes
 *   5. {@link useSwitchableBranches}: every branch for the switch list. While switched the server lists only the
 *      current branch, so the full list is remembered from before the switch ({@link rememberBranches}); this lets
 *      a user go from one branch straight to another
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/authContext'
import { BRANCHES_KEY, useBranches, type Branch } from './branches'
import { queryClient } from './queryClient'
import { tokenStore } from './token'
import { notifyError } from '../utils/notify'
import { ADMIN_CODE, MANAGER_CODE } from '../pages/company/administration/roles/rolesContext'

// #region Asking first

/** A branch: its id and name. */
export type BranchChoice = { id: string; name: string }

/** The branch waiting to be confirmed in the pop-up, or null. */
let asked: BranchChoice | null = null

/** Who is told when a switch is asked for or answered. */
const askListeners = new Set<() => void>()

/** A switch waiting for the user's yes: the pop-up in the top bar shows it. */
export const branchSwitchAsk = {
  /** Opens the confirmation pop-up for this branch. */
  ask(choice: BranchChoice) {
    asked = choice
    askListeners.forEach((fn) => fn())
  },
  /** Closes the pop-up (after Switch or Cancel). */
  clear() {
    asked = null
    askListeners.forEach((fn) => fn())
  },
  /** Calls fn whenever the asked branch changes; returns the stop function. */
  subscribe(fn: () => void) {
    askListeners.add(fn)
    return () => {
      askListeners.delete(fn)
    }
  },
}

// #endregion

// #region Switch in progress

/** The steps of a switch, in order (the loader lists them). */
export type BranchSwitchStep = 'session' | 'profile' | 'data' | 'open'

/** A switch in progress: where it goes (branch and page), the current step, and whether the app moved there. */
export type BranchSwitchState = {
  /** the branch's name, or null = back to Head Branch */
  branch: string | null
  /** the page it opens */
  to: string
  step: BranchSwitchStep
  navigated: boolean
}

/** The switch in progress, or null. */
let switching: BranchSwitchState | null = null

/** Who is told when a switch starts, moves or ends. */
const switchListeners = new Set<() => void>()

/** Sets the switch in progress (null = none). */
function setSwitching(next: BranchSwitchState | null) {
  switching = next
  switchListeners.forEach((fn) => fn())
}

/** Ends the switch once its page is on screen (the watcher calls it). */
export function endBranchSwitch() {
  if (switching) setSwitching(null)
}

/** Calls fn whenever a switch starts or ends; returns the stop function. */
function onSwitching(fn: () => void) {
  switchListeners.add(fn)
  return () => {
    switchListeners.delete(fn)
  }
}

// #endregion

// #region Remembered branch list

/** Where the full branch list is kept while switched. */
const LIST_KEY = 'pt_head_branches'

/** Keeps the full branch list for this sign-in (a new sign-in starts fresh). */
function rememberBranches(list: Branch[]) {
  try {
    window.localStorage.setItem(LIST_KEY, JSON.stringify({ session: tokenStore.startedAt(), list }))
  } catch {
    // storage blocked: while switched, the list shows only the current branch
  }
}

/** The remembered full branch list, when it belongs to this sign-in. */
function rememberedBranches(): Branch[] | null {
  try {
    const raw = window.localStorage.getItem(LIST_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw) as { session?: number; list?: Branch[] }
    return saved.session === tokenStore.startedAt() && Array.isArray(saved.list) ? saved.list : null
  } catch {
    return null
  }
}

// #endregion

// #region Hooks

/** The branch waiting for confirmation, for the pop-up (null = nothing asked). */
export function useBranchSwitchAsk(): BranchChoice | null {
  return useSyncExternalStore(branchSwitchAsk.subscribe, () => asked)
}

/** The branch the signed-in Head Branch user switched into, or null when not switched. */
export function useBranchScope(): BranchChoice | null {
  const { user } = useAuth()
  return user?.activeBranchId ? { id: user.activeBranchId, name: user.activeBranchName ?? user.activeBranchId } : null
}

/** The switch in progress, or null (the page guards wait while there is one). */
export function useBranchSwitching(): BranchSwitchState | null {
  return useSyncExternalStore(onSwitching, () => switching)
}

/** Every branch for the switch list: the live list at Head Branch, the remembered one while switched. */
export function useSwitchableBranches(): Branch[] {
  const scope = useBranchScope()
  const { data } = useBranches(!scope)
  useEffect(() => {
    if (!scope && data?.length) rememberBranches(data)
  }, [scope, data])
  if (!scope) return data ?? []
  return rememberedBranches() ?? [{ branchId: scope.id, branchName: scope.name } as Branch]
}

/** Switches into a branch or back (null), then opens the right overview; busy while it runs (errors show a toast). */
export function useBranchSwitcher() {
  const { user, switchBranch } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  /** Returns true when the switch worked (a toast shows the error otherwise). */
  const go = async (choice: BranchChoice | null) => {
    const lead = user?.roleCode === ADMIN_CODE || user?.roleCode === MANAGER_CODE
    const to = lead ? (choice ? '/branch-overview' : '/company-overview') : '/accounting-overview'
    const branch = choice?.name ?? null
    setBusy(true)
    setSwitching({ branch, to, step: 'session', navigated: false })
    try {
      // at Head Branch: keep the full list, the server shows only one branch once switched
      const list = queryClient.getQueryData<Branch[]>(BRANCHES_KEY)
      if (!user?.activeBranchId && list?.length) rememberBranches(list)
      await switchBranch(choice?.id ?? null, (step) => setSwitching({ branch, to, step, navigated: false }))
      navigate(to)
      // the watcher ends the switch once this page is on screen
      setSwitching({ branch, to, step: 'open', navigated: true })
      return true
    } catch (err) {
      setSwitching(null)
      notifyError(err instanceof Error ? err.message : 'The branch could not be switched.')
      return false
    } finally {
      setBusy(false)
    }
  }

  return { go, busy }
}

// #endregion
