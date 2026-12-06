/**
 * ==========================================================================================
 *  ROLES PROVIDER: answers "may the signed-in user open this?" for every page and button
 * ==========================================================================================
 *
 * How it decides, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RolesProvider}: reads the signed-in user (role, platform-admin flag) and their real permissions
 *      ("PAGE:ACTION", from {@link useMyPermissions}, or the login reply until that loads)
 *   2. can(): platform admin -> only the platform area; company Admin -> everything else; everyone else, with or
 *      without a known role name -> {@link permitsReal} (areas the backend has no permission for stay Admin only)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useCallback, useMemo, type ReactNode } from 'react'
import { useAuth } from '../../../../auth/authContext'
import { useMyPermissions } from '../../../../api/roles'
import { ADMIN_ROLE, RolesContext, type RolesContextValue } from './rolesContext'
import { permitsReal } from './rolesData'

// #region Provider

/** Gives can() and the current role to every page. */
export function RolesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const isCompanyUser = !!user && !user.isPlatformAdmin

  // the signed-in user's role comes from the login response
  const currentRole = useMemo(() => (user?.role ? { name: user.role } : null), [user])

  // the latest permissions from the server (so a role change shows after a refresh), else the login reply's
  const { data: fresh } = useMyPermissions(isCompanyUser && user?.role !== ADMIN_ROLE)
  const granted = useMemo(() => new Set(fresh ?? user?.authorities ?? []), [fresh, user])

  const can = useCallback(
    (area?: string | null, action = 'view', page?: string) => {
      // the master dashboard belongs to the platform owner only, and the owner sees nothing else
      if (user?.isPlatformAdmin) return area === 'platform'
      if (area === 'platform') return false // not even a company Admin
      if (!area) return true // open to everyone
      if (currentRole?.name === ADMIN_ROLE) return true // Admin never gets locked out of the UI
      // the permissions decide, even when the role's name is unknown (reading it needs Users -> View)
      return permitsReal(granted, area, action, page)
    },
    [currentRole, granted, user?.isPlatformAdmin],
  )

  const value = useMemo<RolesContextValue>(() => ({ currentRole, can }), [currentRole, can])

  return <RolesContext.Provider value={value}>{children}</RolesContext.Provider>
}

// #endregion
