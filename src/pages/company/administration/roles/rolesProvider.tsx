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
 *   3. The Branches page ({@link BRANCHES_PAGE}) is for Companies only: hidden for an Individual account
 *      ({@link useMyCompany}); otherwise it follows the Company Profile rights, as the backend does
 *   4. Company Dashboard ({@link COMPANY_OVERVIEW_PAGE}) is for a Company's Head Admin and Head Manager; Branch Dashboard
 *      ({@link BRANCH_OVERVIEW_PAGE}) for a branch's Admin and Manager (also a Head Admin / Manager switched into a
 *      branch). Accountants and custom roles never see either; they land on the Accounting Dashboard
 *   5. A branch user (role tied to a branch, even a branch Admin) may only VIEW the company-level pages
 *      ({@link COMPANY_LEVEL_PAGES}); changing them is for head office. On Branches they may edit their own branch
 *   6. A Head Branch user switched into a branch ({@link useBranchScope}) is treated like that branch's user, with
 *      that branch role's permissions (read again after the switch)
 *   7. Approval Hierarchy ({@link APPROVAL_HIERARCHY_PAGE}): a Company's Head Branch only (an Individual has no internal
 *      steps; a branch user gets 403); the Head Admin only, whatever the role's boxes say
 *   8. The Requests page ({@link REQUESTS_PAGE}): Head Branch Admin / Manager ({@link isRequestDecider}) always;
 *      anyone else (a branch user, or a Head Accountant / custom head office role) once they have sent a request ({@link sentBy}), to follow its status, or when a request
 *      waits at their approval step ({@link useWaitingForMe}, e.g. a Branch Admin approving a transfer in), or
 *      when a request has a step for their role in their branch (so the page stays open after they decide it)
 *   9. Security Settings and Theme Settings ({@link HEAD_ADMIN_PAGES}): the Head Admin only (company-wide settings);
 *      a Branch Admin, a switched-in Head Admin and every other role cannot open them
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useCallback, useMemo, type ReactNode } from 'react'
import { useAuth } from '../../../../auth/authContext'
import { isRequestDecider, sentBy, useMyPermissions } from '../../../../api/roles'
import { useMyChangeRequests, useMyCompany, useWaitingForMe } from '../../../../api/companies'
import { useBranchScope } from '../../../../api/branchScope'
import { ADMIN_CODE, MANAGER_CODE, RolesContext, type RolesContextValue } from './rolesContext'
import { permitsReal } from './rolesData'

// #region Provider

/** The Branches page key; it uses the Company Profile permissions. */
const BRANCHES_PAGE = 'branches'

/** The Company Dashboard page key: Head Branch of a Company only, with the Company Profile view right. */
const COMPANY_OVERVIEW_PAGE = 'company-overview'

/** The Branch Dashboard page key: a branch's Admin only, about their own branch. */
const BRANCH_OVERVIEW_PAGE = 'branch-overview'

/** The Approval Hierarchy page key: a Company's Head Branch only, with the Company Profile rights. */
const APPROVAL_HIERARCHY_PAGE = 'approval-hierarchy'

/** The Requests page key: for those who decide requests, and for branch users who sent one. */
const REQUESTS_PAGE = 'requests'

/** Company-wide settings only the Head Admin may open (decided by the product owner, 28 Dec 2026). */
const HEAD_ADMIN_PAGES = ['security', 'theme-settings']

/** Pages a branch user may look at but not change (the backend answers 403 to a branch user). */
const COMPANY_LEVEL_PAGES = ['company-profile', 'subscription']

/** Gives can() and the current role to every page. */
export function RolesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const isCompanyUser = !!user && !user.isPlatformAdmin

  // the signed-in user's role comes from the login response
  const currentRole = useMemo(() => (user?.role ? { name: user.role, code: user.roleCode } : null), [user])

  // the latest permissions from the server (so a role change shows after a refresh), else the login reply's
  // an Admin uses the sign-in list, except after a branch switch: then the branch Admin's permissions apply
  const { data: fresh } = useMyPermissions(isCompanyUser && (user?.roleCode !== ADMIN_CODE || !!user?.activeBranchId))
  const granted = useMemo(() => new Set(fresh ?? user?.authorities ?? []), [fresh, user])

  // only a Company may have branches
  const { data: company } = useMyCompany(isCompanyUser)
  const individual = company?.businessType === 'INDIVIDUAL'
  // a branch user, or a Head Branch user who stepped into a branch
  const scope = useBranchScope()
  const branchUser = !!user?.branchId || !!scope
  // anyone who is not a decider sees Requests only when one is theirs, so their requests are read
  const decider = isRequestDecider(user?.roleCode, branchUser)
  const checkMine = isCompanyUser && !decider && !individual
  const { data: changeRequests } = useMyChangeRequests(checkMine)
  const sentOne = !!user && (changeRequests ?? []).some((r) => sentBy(r, user))
  // a request (e.g. a role change or transfer) waiting at this user's approval step
  const { data: waitingIds } = useWaitingForMe(checkMine)
  const myTurn = (waitingIds?.size ?? 0) > 0
  // a request with a step for this user's role in this user's branch (waiting, or already decided by them)
  const myBranch = user?.activeBranchId ?? user?.branchId ?? null
  const hasMyStep = !!user?.roleCode && (changeRequests ?? []).some((r) =>
    (r.steps ?? []).some((s) => !s.platform && s.roleCode === user.roleCode && (s.branchId ?? null) === myBranch),
  )

  const can = useCallback(
    (area?: string | null, action = 'view', page?: string) => {
      // the master dashboard belongs to the platform owner only, and the owner sees nothing else
      if (user?.isPlatformAdmin) return area === 'platform'
      if (area === 'platform') return false // not even a company Admin
      if (!area) return true // open to everyone
      if (page === REQUESTS_PAGE) return !individual && (decider || sentOne || myTurn || hasMyStep)
      if (page === APPROVAL_HIERARCHY_PAGE) {
        // the Head Admin only (the backend lets only the Head Admin change a hierarchy)
        return !individual && !branchUser && currentRole?.code === ADMIN_CODE
      }
      if (HEAD_ADMIN_PAGES.includes(page ?? '')) return !branchUser && currentRole?.code === ADMIN_CODE
      // the dashboards: Admins and Managers only (decided by the product owner, 28 Dec 2026)
      const lead = currentRole?.code === ADMIN_CODE || currentRole?.code === MANAGER_CODE
      if (page === BRANCH_OVERVIEW_PAGE) return !individual && branchUser && lead
      if (page === COMPANY_OVERVIEW_PAGE) return !individual && !branchUser && lead
      if (page === BRANCHES_PAGE) {
        if (individual) return false
        // a branch user may open and edit their own branch, never add or delete one
        if (branchUser && (action === 'create' || action === 'delete')) return false
        // the backend asks COMPANY_PROFILE:UPDATE for every branch change
        if (action !== 'view') action = 'edit'
        page = 'company-profile'
      } else if (branchUser && action !== 'view' && COMPANY_LEVEL_PAGES.includes(page ?? '')) {
        return false
      }
      if (currentRole?.code === ADMIN_CODE) return true // Admin never gets locked out of the UI
      // the permissions decide, even when the role's name is unknown (reading it needs Users -> View)
      return permitsReal(granted, area, action, page)
    },
    [currentRole, granted, individual, branchUser, decider, sentOne, myTurn, hasMyStep, user?.isPlatformAdmin],
  )

  const value = useMemo<RolesContextValue>(() => ({ currentRole, can }), [currentRole, can])

  return <RolesContext.Provider value={value}>{children}</RolesContext.Provider>
}

// #endregion
