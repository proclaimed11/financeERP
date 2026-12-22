/**
 * ==========================================================================================
 *  BRANCH SCOPE: the branch a Head Branch user has stepped into ("work in branch")
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link branchSwitchAsk}.ask: picking a branch (top-bar switcher, Company Overview, branch profile) first opens
 *      the confirmation pop-up (switchBranchDialog.tsx, read with {@link useBranchSwitchAsk})
 *   2. {@link branchScope}.enter: once confirmed, the branch is saved for this sign-in only, and every screen reloads
 *      its data
 *   3. {@link branchScope}.get: every API call reads it, and client.ts sends it as the X-Branch-Id header
 *   4. {@link useBranchScope}: pages and the top bar read the chosen branch, and update when it changes
 *   5. {@link useBranchScopeActive}: asks the server (GET /users/me) whether it really worked in that branch
 *      (actingBranchId); until the backend supports the header it says no, and the banner says so
 *   6. {@link branchScope}.leave: back to Head Branch (all branches). A new sign-in starts at Head Branch too
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { tokenStore } from './token'
import { queryClient } from './queryClient'
import { api } from './client'

// #region Store

/** The chosen branch: its id and name. */
export type BranchChoice = { id: string; name: string }

/** Where the choice is kept in this browser. */
const KEY = 'pt_branch_scope'

/** Who is told when the choice changes. */
const listeners = new Set<() => void>()

/** The saved text, but only when it belongs to this sign-in (a new sign-in starts at Head Branch). */
function readRaw(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const saved = JSON.parse(raw) as { session?: number }
    return saved.session === tokenStore.startedAt() ? raw : null
  } catch {
    return null
  }
}

/** Saves (or forgets) the choice, tells everyone, and reloads every screen's data for the new branch. */
function write(choice: BranchChoice | null) {
  try {
    if (choice) window.localStorage.setItem(KEY, JSON.stringify({ ...choice, session: tokenStore.startedAt() }))
    else window.localStorage.removeItem(KEY)
  } catch {
    // storage blocked: the choice is lost on refresh
  }
  listeners.forEach((fn) => fn())
  void queryClient.invalidateQueries()
}

/** The branch a Head Branch user is working in. */
export const branchScope = {
  /** The chosen branch, or null = Head Branch (all branches). */
  get(): BranchChoice | null {
    const raw = readRaw()
    if (!raw) return null
    const { id, name } = JSON.parse(raw) as BranchChoice
    return { id, name }
  },
  /** Steps into a branch. */
  enter(choice: BranchChoice) {
    write(choice)
  },
  /** Back to Head Branch. */
  leave() {
    write(null)
  },
  /** Calls fn whenever the choice changes; returns the stop function. */
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
}

// #region Asking first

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

// #region Hooks

/** The branch waiting for confirmation, for the pop-up (null = nothing asked). */
export function useBranchSwitchAsk(): BranchChoice | null {
  return useSyncExternalStore(branchSwitchAsk.subscribe, () => asked)
}

/** The chosen branch for a component, updated when it changes (null = Head Branch). */
export function useBranchScope(): BranchChoice | null {
  const raw = useSyncExternalStore(branchScope.subscribe, readRaw)
  if (!raw) return null
  const { id, name } = JSON.parse(raw) as BranchChoice
  return { id, name }
}

/** True when the server confirms it answers as the chosen branch; false until the backend supports X-Branch-Id. */
export function useBranchScopeActive(choice: BranchChoice | null) {
  const { data, isLoading } = useQuery({
    queryKey: ['branch-scope-check', choice?.id],
    queryFn: () =>
      api('/api/v1/users/me', { schema: z.object({ actingBranchId: z.string().nullish() }).passthrough() }),
    enabled: !!choice,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
  return { checking: !!choice && isLoading, active: !!choice && data?.actingBranchId === choice.id }
}

// #endregion
