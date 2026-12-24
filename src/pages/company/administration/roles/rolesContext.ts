/**
 * ==========================================================================================
 *  ROLES CONTEXT: the signed-in user's role and the one permission check, shared with every page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ADMIN_CODE} / {@link MANAGER_CODE}: the fixed role keys the backend sends as roleCode
 *   2. {@link RolesContext}: filled by rolesProvider.tsx with the current role and can()
 *   3. {@link useRoles}: how a page reads them
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { createContext, useContext } from 'react'

// #region Role codes

/** The Admin role's fixed key: it always sees everything, so nobody can lock themselves out. */
export const ADMIN_CODE = 'ADMIN'
/** The Manager role's fixed key. */
export const MANAGER_CODE = 'MANAGER'

// #endregion

// #region Context

export type RolesContextValue = {
  /** the role of the signed-in user, taken from the login response. Null when the user has no role */
  currentRole: { name: string; code: string | null } | null
  /** The one permission check used everywhere. Admin passes every check. */
  can: (area?: string | null, action?: string, page?: string) => boolean
}

/** Holds the current role and can(). */
export const RolesContext = createContext<RolesContextValue | null>(null)

/** Reads the current role and can(). */
export function useRoles() {
  const context = useContext(RolesContext)
  if (!context) throw new Error('useRoles must be used within RolesProvider')
  return context
}

// #endregion
