/**
 * ==========================================================================================
 *  MY BRANCH OVERVIEW: a branch Admin's home page, about their own branch only
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link MyBranchOverviewPage}: the Branch Admin's and Branch Manager's first page after sign-in (App.tsx), with the "Hi, <name>"
 *      greeting. The branch is the user's own, or the one a Head Branch user switched into ({@link useBranchScope}).
 *      The backend already limits a branch user's branches, users and roles to their branch
 *   2. {@link BranchDetails}: Branch ID, region, district, created, and Edit (reuses {@link BranchDialog})
 *   3. Stat cards ({@link StatWidget}): staff, active, invites pending, roles (only for someone who may open Roles; a
 *      Manager gets 403), role requests waiting
 *   4. {@link MyRequests}: the branch's newest 5 role requests with their status ({@link RequestStatusBadge});
 *      "View all" opens the Requests page
 *   5. {@link StaffPreview}: the newest 5 staff with role and status; "View all" opens Users
 *   No plan limits or company figures: those belong to the Head Branch (Company Dashboard)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { Badge, Button, Skeleton, Text } from '@mantine/core'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { PageState } from '../../../../components/pageState'
import { StatWidget } from '../../../../components/statsWidgets'
import { AppIcon } from '../../../../components/appIcon'
import { useBranches, type Branch } from '../../../../api/branches'
import { useBranchScope } from '../../../../api/branchScope'
import { toCompanyUser, useCompanyRoles, useCompanyUsers } from '../../../../api/users'
import { roleRequestInfo, sentBy } from '../../../../api/roles'
import { useMyChangeRequests } from '../../../../api/companies'
import type { ChangeRequest } from '../../../../api/platform'
import { useAuth } from '../../../../auth/authContext'
import { useRoles } from '../roles/rolesContext'
import { RequestStatusBadge } from '../requests/requests'
import type { CompanyUser } from '../users/usersData'
import { BranchDialog } from './branches'

// #region Helpers

/** The white card every block sits in. */
const CARD = 'rounded-md bg-white p-4 shadow-card'

/** How many items each preview shows before "View all". */
const PREVIEW = 5

/** "2026-12-16T..." -> "16 Dec 2026". */
const day = (iso?: string | null) => (iso ? dayjs(iso).format('DD MMM YYYY') : '—')

/** A preview card: title with icon and count, an optional "View all", then its rows. */
function PreviewCard({
  icon,
  title,
  count,
  onViewAll,
  children,
}: {
  icon: string
  title: string
  count?: number
  onViewAll?: () => void
  children: ReactNode
}) {
  return (
    <div className={CARD}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AppIcon name={icon} size={15} className="text-brand" />
          <Text size="sm" fw={600}>
            {title}
            {count !== undefined ? ` (${count})` : ''}
          </Text>
        </div>
        {onViewAll && (
          <Button size="compact-xs" variant="subtle" onClick={onViewAll}>
            View all
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}

/** Placeholder rows while a preview loads. */
function PreviewSkeleton() {
  return (
    <div className="space-y-3 py-1">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} height={34} radius="sm" />
      ))}
    </div>
  )
}

/** The text shown when a preview has nothing. */
function PreviewEmpty({ text }: { text: string }) {
  return (
    <Text size="sm" c="dimmed" ta="center" py="lg">
      {text}
    </Text>
  )
}

// #endregion

// #region Blocks

/** One label / value pair in the details card. */
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.06em]">
        {label}
      </Text>
      <Text size="sm" fw={500} className="truncate text-slate-800">
        {value || '—'}
      </Text>
    </div>
  )
}

/** The branch's details, with Edit for whoever may change them. */
function BranchDetails({ branch, canEdit }: { branch: Branch; canEdit: boolean }) {
  const [editing, setEditing] = useState(false)
  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-4 md:grid-cols-4">
          <Detail label="Branch ID" value={branch.branchId} />
          <Detail label="Region" value={branch.region ?? ''} />
          <Detail label="District" value={branch.district ?? ''} />
          <Detail label="Created" value={day(branch.createdAt)} />
        </div>
        {canEdit && (
          <Button size="compact-sm" variant="light" leftSection={<AppIcon name="pencil" size={14} />} onClick={() => setEditing(true)}>
            Edit branch
          </Button>
        )}
      </div>
      <BranchDialog key={editing ? branch.branchId : 'closed'} edit={editing ? { mode: 'edit', branch } : null} onClose={() => setEditing(false)} />
    </div>
  )
}

/** The branch's newest role requests with their status. */
function MyRequests({ requests, loading, onViewAll }: { requests: ChangeRequest[]; loading: boolean; onViewAll?: () => void }) {
  const newest = [...requests].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, PREVIEW)
  return (
    <PreviewCard icon="hourglass" title="My requests" count={loading ? undefined : requests.length} onViewAll={requests.length > 0 ? onViewAll : undefined}>
      {loading ? (
        <PreviewSkeleton />
      ) : newest.length === 0 ? (
        <PreviewEmpty text="No requests sent yet. New roles you ask for show here." />
      ) : (
        <ul className="divide-y divide-gray-100">
          {newest.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-gray-800">New role: {roleRequestInfo(r).roleName}</div>
                <div className="text-xs text-gray-500">
                  Sent {day(r.createdAt)}
                  {r.rejectionReason ? ` · ${r.rejectionReason}` : ''}
                </div>
              </div>
              <RequestStatusBadge request={r} />
            </li>
          ))}
        </ul>
      )}
    </PreviewCard>
  )
}

/** A staff member's status: invite pending, active or switched off. */
const staffStatus = (u: CompanyUser) =>
  !u.verified ? { label: 'Invite pending', color: 'yellow' } : u.active ? { label: 'Active', color: 'green' } : { label: 'Inactive', color: 'gray' }

/** The branch's newest staff with role and status. */
function StaffPreview({ staff, loading, onViewAll }: { staff: CompanyUser[]; loading: boolean; onViewAll?: () => void }) {
  const newest = [...staff].sort((a, b) => b.created.localeCompare(a.created)).slice(0, PREVIEW)
  return (
    <PreviewCard icon="users" title="Staff" count={loading ? undefined : staff.length} onViewAll={onViewAll}>
      {loading ? (
        <PreviewSkeleton />
      ) : newest.length === 0 ? (
        <PreviewEmpty text="No staff in this branch yet." />
      ) : (
        <ul className="divide-y divide-gray-100">
          {newest.map((u) => {
            const s = staffStatus(u)
            return (
              <li key={u.id} className="flex items-center gap-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-600">
                  {(u.name || u.email).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-gray-800">{u.name || u.email}</div>
                  <div className="truncate text-xs text-gray-500">{u.role ?? 'No role'}</div>
                </div>
                <Badge variant="light" radius="sm" size="sm" color={s.color}>
                  {s.label}
                </Badge>
              </li>
            )
          })}
        </ul>
      )}
    </PreviewCard>
  )
}

// #endregion

// #region Page

/** The branch Admin's Branch Dashboard (route /branch-overview). */
export function MyBranchOverviewPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { can } = useRoles()
  // a Manager may not read roles (403), so the Roles card is left out instead of a false 0
  const showRoles = can('administration', 'view', 'roles')
  const scope = useBranchScope()
  const branchId = scope?.id ?? user?.branchId ?? null

  const branchesQuery = useBranches()
  const usersQuery = useCompanyUsers()
  const { data: roles = [], isLoading: rolesLoading } = useCompanyRoles()
  const { data: changes = [], isLoading: requestsLoading } = useMyChangeRequests()

  const branch = (branchesQuery.data ?? []).find((b) => b.branchId === branchId)
  const staff = useMemo(
    () => (usersQuery.data ?? []).map(toCompanyUser).filter((u) => u.branchId === branchId),
    [usersQuery.data, branchId],
  )
  const branchRoles = roles.filter((r) => (r.branchId ?? null) === branchId)
  // the branch's new-role requests (by the branch in the request, or sent by this user)
  const requests = useMemo(
    () => changes.filter((r) => r.changeType === 'ROLE_UPDATE' && (roleRequestInfo(r).branchId === branchId || (!!user && sentBy(r, user)))),
    [changes, branchId, user],
  )
  const waiting = requests.filter((r) => r.status === 'PENDING').length
  const active = staff.filter((u) => u.active && u.verified).length
  const pending = staff.filter((u) => !u.verified).length

  return (
    <DashboardLayout
      title={
        // "Hi, Jane Doe": the greeting lives on the landing page
        user?.name ? (
          <>
            Hi, <span className="font-semibold text-brand">{user.name}</span>
          </>
        ) : (
          'Hi'
        )
      }
      subtitle={
        <>
          Here's how <span className="font-semibold text-gray-800">{branch?.branchName ?? scope?.name ?? user?.branchName ?? 'your branch'}</span> is doing
          today.
        </>
      }
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Branch Dashboard' }]}
    >
      <PageState
        loading={branchesQuery.isLoading}
        error={branchesQuery.error instanceof Error ? branchesQuery.error.message : !branch && !branchesQuery.isLoading ? 'This branch could not be found.' : null}
        onRetry={() => void branchesQuery.refetch()}
      >
        {branch && (
          <div className="space-y-4">
            <BranchDetails branch={branch} canEdit={can('administration', 'edit', 'branches')} />

            <div className={`grid gap-4 sm:grid-cols-2 ${showRoles ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
              <StatWidget label="Staff" value={usersQuery.isLoading ? '—' : staff.length} icon="users" color="#0ea5e9" hint="Everyone in this branch" />
              <StatWidget label="Active staff" value={usersQuery.isLoading ? '—' : active} icon="circle-user-round" color="#10b981" hint="Signed up and switched on" />
              <StatWidget label="Invites pending" value={usersQuery.isLoading ? '—' : pending} icon="mail" color="#f59e0b" hint="Have not set a password yet" />
              {showRoles && <StatWidget label="Roles" value={rolesLoading ? '—' : branchRoles.length} icon="key-round" color="#6366f1" hint="Roles in this branch" />}
              <StatWidget
                label="Role requests"
                value={requestsLoading ? '—' : waiting}
                icon="hourglass"
                color="#ef4444"
                hint={waiting > 0 ? 'Waiting for Head Branch' : 'Nothing waiting'}
              />
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-2">
              <MyRequests
                requests={requests}
                loading={requestsLoading}
                onViewAll={can('administration', 'view', 'requests') ? () => navigate('/requests') : undefined}
              />
              <StaffPreview
                staff={staff}
                loading={usersQuery.isLoading}
                onViewAll={can('administration', 'view', 'users') ? () => navigate('/users') : undefined}
              />
            </div>
          </div>
        )}
      </PageState>
    </DashboardLayout>
  )
}

// #endregion
