/**
 * ==========================================================================================
 *  ROLES PROVIDER: answers "may the signed-in user open this?" for every page and button
 * ==========================================================================================
 *
 * How it decides, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RolesProvider}: reads the signed-in user (role, platform-admin flag)
 *   2. can(): platform admin -> only the platform area; company Admin -> everything else;
 *      other roles -> their permissions (mapped from the real ones in a later step)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { useAuth } from '../../../../auth/authContext'
import { ADMIN_ROLE, RolesContext, type RolesContextValue } from './rolesContext'
import { MODULES, permits, toPermissions } from './rolesData'

// #region Provider

/** Gives can() and the current role to every page. */
export function RolesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()

  // the signed-in user's role comes from the login response
  const currentRole = useMemo(() => (user?.role ? { name: user.role } : null), [user])

  // what that role may do, from the database
  const permissions = useMemo(() => toPermissions(user?.permissions ?? []), [user])

  const can = useCallback(
    (area?: string | null, action = 'view', page?: string) => {
      // the master dashboard belongs to the platform owner only, and the owner sees nothing else
      if (user?.isPlatformAdmin) return area === 'platform'
      if (area === 'platform') return false // not even a company Admin
      if (!area) return true // open to everyone
      if (!currentRole) return false // a user with no role
      if (currentRole.name === ADMIN_ROLE) return true // Admin never gets locked out of the UI
      return permits(permissions, area, action, page)
    },
    [currentRole, permissions, user?.isPlatformAdmin],
  )

  // development only: lists what the UI asks for and the database does not have
  useEffect(() => {
    if (!import.meta.env.DEV || user?.role !== ADMIN_ROLE || user.permissions.length === 0) return
    const have = new Set(user.permissions.map((g) => `${g.area}.${g.page ?? '*'}.${g.action}`))
    const missing = MODULES.flatMap((m) =>
      (m.pages ?? [{ key: '*', actions: m.actions }]).flatMap((p) =>
        p.actions
          .filter((a) => !have.has(`${m.key}.${p.key}.${a}`) && !have.has(`${m.key}.*.${a}`))
          .map((a) => `${m.key}.${p.key}.${a}`),
      ),
    )
    if (missing.length > 0) console.warn('The UI asks for permissions the database does not have:', missing)
  }, [user])

  const value = useMemo<RolesContextValue>(() => ({ currentRole, can }), [currentRole, can])

  return <RolesContext.Provider value={value}>{children}</RolesContext.Provider>
}

// #endregion