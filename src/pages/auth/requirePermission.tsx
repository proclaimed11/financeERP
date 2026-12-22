/**
 * ==========================================================================================
 *  REQUIRE PERMISSION: guards a page (or a button) so only roles with the permission reach it
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RequirePermission}: wraps a group of routes; without the permission the user lands on the 403 page.
 *      While a branch switch runs ({@link useBranchSwitching}) it shows a spinner instead, so the old page is not
 *      judged with the new branch's role for a moment
 *   2. {@link Can}: shows its children only with the permission (for buttons)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { Loader } from '@mantine/core'
import { useRoles } from '../company/administration/roles/rolesContext'
import { useBranchSwitching } from '../../api/branchScope'

// #region Guards

type GuardProps = {
  /** a MODULES key from rolesData.ts, like 'loans' */
  area: string
  /** a page key of that area, like 'approvals'. Without it the check is "anywhere in the area" */
  page?: string
  /** default 'view' */
  action?: string
}

// wraps a group of routes: without the permission the user lands on the 403 page
export function RequirePermission({ area, page, action = 'view' }: GuardProps) {
  const { can } = useRoles()
  const switching = useBranchSwitching()
  if (switching)
    return (
      <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true">
        <Loader size="sm" />
      </div>
    )
  return can(area, action, page) ? <Outlet /> : <Navigate to="/no-access" replace />
}

type CanProps = GuardProps & {
  /** shown instead of the children when the permission is missing, nothing by default */
  fallback?: ReactNode
  children: ReactNode
}

// for the later button pass: <Can area="loans" page="approvals" action="approve"><Button>Approve</Button></Can>
export function Can({ area, page, action = 'view', fallback = null, children }: CanProps) {
  const { can } = useRoles()
  return <>{can(area, action, page) ? children : fallback}</>
}

// #endregion
