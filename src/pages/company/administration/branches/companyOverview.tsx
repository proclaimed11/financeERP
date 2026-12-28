/**
 * ==========================================================================================
 *  COMPANY OVERVIEW: the Head Branch's view of the whole company, every branch at a glance
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link CompanyOverviewPage}: the Head Admin's and Head Manager's first page after sign-in (App.tsx), with the "Hi, <name>"
 *      greeting (Accounting Dashboard then skips it). Reads the branches,
 *      users, roles, new-role requests and the plan
 *   2. {@link buildRows}: one line per place (Head Branch first, then each branch) with its staff counts; the roles
 *      count shows only for someone who may open Roles (a Manager may not: the server answers 403)
 *   3. Stat cards ({@link StatWidget}): branches and staff (with the plan's limits as a hint), active staff, invites pending,
 *      role requests waiting (just figures, not clickable)
 *   4. {@link WaitingRequests}: the newest 5 requests waiting for this user (approve / reject from the ⋮ menu), with
 *      "View all" opening the Requests page (requests.tsx) for search, filters, bulk decisions and history
 *   5. {@link BranchList}: beside the requests, a searchable, paged list card of every place (Head Branch first);
 *      an item opens that branch's profile (branchProfile.tsx), and its ⋮ menu can also switch to the branch
 *      (after a "Switch to?" pop-up, {@link branchSwitchAsk}). Side by side on wide screens, stacked on small ones
 *   No money figures yet: the backend has no branch-level finance data
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ActionIcon, Badge, Button, Menu, Pagination, Text, TextInput } from '@mantine/core'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { PageState } from '../../../../components/pageState'
import { StatWidget } from '../../../../components/statsWidgets'
import { HEAD_OFFICE, useBranches, type Branch } from '../../../../api/branches'
import { toCompanyUser, useCompanyRoles, useCompanyUsers } from '../../../../api/users'
import { roleRequestInfo, useRoleRequests } from '../../../../api/roles'
import { useCurrentSubscription } from '../../../../api/subscriptions'
import { branchSwitchAsk } from '../../../../api/branchScope'
import { AppIcon } from '../../../../components/appIcon'
import type { CompanyUser } from '../users/usersData'
import type { RoleResponse } from '../../../../api/schemas'
import { type ChangeRequest } from '../../../../api/platform'
import { WaitingRequests } from '../requests/requests'
import { useAuth } from '../../../../auth/authContext'
import { useRoles } from '../roles/rolesContext'

// #region Rows

/** One place (Head Branch or a branch) with its counts. */
type PlaceRow = {
  /** the branch id, or "head" for the Head Branch */
  key: string
  branchId: string | null
  name: string
  region: string
  users: number
  active: number
  pending: number
  roles: number
  requests: number
}

/** Head Branch first, then each branch by id, each with its staff, roles and waiting role requests. */
function buildRows(branches: Branch[], users: CompanyUser[], roles: RoleResponse[], requests: ChangeRequest[]): PlaceRow[] {
  const places: { branchId: string | null; name: string; region: string }[] = [
    { branchId: null, name: HEAD_OFFICE, region: '' },
    ...[...branches]
      .sort((a, b) => a.branchId.localeCompare(b.branchId))
      .map((b) => ({ branchId: b.branchId, name: b.branchName, region: [b.region, b.district].filter(Boolean).join(' · ') })),
  ]
  return places.map((p) => {
    const staff = users.filter((u) => u.branchId === p.branchId)
    return {
      key: p.branchId ?? 'head',
      branchId: p.branchId,
      name: p.name,
      region: p.region,
      users: staff.length,
      // an invited user who has not set a password yet counts as "invite pending", not active
      active: staff.filter((u) => u.active && u.verified).length,
      pending: staff.filter((u) => !u.verified).length,
      roles: roles.filter((r) => (r.branchId ?? null) === p.branchId).length,
      requests: requests.filter((r) => roleRequestInfo(r).branchId === p.branchId).length,
    }
  })
}

/** "3 of 5 allowed", "Unlimited", or nothing when the plan is not known. */
const limitHint = (count: number, max?: number | null, known = true) =>
  !known ? undefined : max === null || max === undefined ? 'Unlimited on your plan' : `${count} of ${max} allowed`

// #endregion

// #region Colours

/** The colour of the "Invites pending" card (amber = waiting). */
const PENDING_COLOR = '#f59e0b'

// #endregion

// #region Branch list

/** How many places one page of the list shows. */
const PLACES_PER_PAGE = 8

/** A small figure under a place's name, e.g. "12 staff". */
function Figure({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className={`font-semibold ${tone ?? 'text-gray-700'}`}>{value}</span> {label}
    </span>
  )
}

/** The list card of every place: search, 8 per page, click to open, ⋮ to switch. */
function BranchList({ rows, showRoles }: { rows: PlaceRow[]; showRoles: boolean }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? rows.filter((r) => `${r.name} ${r.region}`.toLowerCase().includes(q)) : rows
  }, [rows, search])
  const pages = Math.max(1, Math.ceil(shown.length / PLACES_PER_PAGE))
  const current = Math.min(page, pages)
  const slice = shown.slice((current - 1) * PLACES_PER_PAGE, current * PLACES_PER_PAGE)
  const open = (r: PlaceRow) => navigate(r.branchId ? `/branches/${r.branchId}` : '/users')

  return (
    <div className="rounded-md bg-white p-4 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AppIcon name="diagram-flow-vertical" size={15} className="text-brand" />
          <Text size="sm" fw={600}>
            Branches ({rows.length})
          </Text>
        </div>
        <Button size="compact-xs" variant="subtle" onClick={() => navigate('/branches')}>
          View all
        </Button>
      </div>
      {rows.length > PLACES_PER_PAGE && (
        <TextInput
          size="xs"
          mb="sm"
          placeholder="Search branch or location"
          leftSection={<AppIcon name="search" size={14} />}
          value={search}
          onChange={(e) => {
            setSearch(e.currentTarget.value)
            setPage(1)
          }}
        />
      )}

      {slice.length === 0 ? (
        <Text size="sm" c="dimmed" ta="center" py="lg">
          No branch matches "{search}"
        </Text>
      ) : (
        <ul className="divide-y divide-gray-100">
          {slice.map((r) => (
            <li
              key={r.key}
              role="button"
              tabIndex={0}
              onClick={() => open(r)}
              onKeyDown={(e) => e.key === 'Enter' && open(r)}
              className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2.5 hover:bg-gray-50"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  r.branchId ? 'bg-gray-100 text-gray-600' : 'bg-brand text-white'
                }`}
              >
                {r.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`truncate text-sm font-medium ${r.branchId ? 'text-gray-800' : 'text-brand'}`}>{r.name}</span>
                  {r.requests > 0 && (
                    <Badge size="xs" color="red" variant="light">
                      {r.requests} {r.requests === 1 ? 'request' : 'requests'}
                    </Badge>
                  )}
                </div>
                {r.region && <div className="truncate text-xs text-gray-500">{r.region}</div>}
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-gray-500">
                  <Figure value={r.users} label="staff" />
                  <Figure value={r.active} label="active" tone="text-emerald-600" />
                  {r.pending > 0 && <Figure value={r.pending} label="invited" tone="text-amber-600" />}
                  {showRoles && <Figure value={r.roles} label="roles" />}
                </div>
              </div>
              {r.branchId && (
                <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <Menu position="bottom-end" shadow="md" width={190} withinPortal>
                    <Menu.Target>
                      <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Actions for ${r.name}`}>
                        <AppIcon name="ellipsis-vertical" />
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item leftSection={<AppIcon name="eye" />} onClick={() => open(r)}>
                        Open profile
                      </Menu.Item>
                      <Menu.Item
                        leftSection={<AppIcon name="arrow-left-right" />}
                        onClick={() => branchSwitchAsk.ask({ id: r.branchId as string, name: r.name })}
                      >
                        Switch to this branch
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Text size="xs" c="dimmed">
            {(current - 1) * PLACES_PER_PAGE + 1}–{Math.min(current * PLACES_PER_PAGE, shown.length)} of {shown.length}
          </Text>
          <Pagination size="xs" total={pages} value={current} onChange={setPage} />
        </div>
      )}
    </div>
  )
}

// #endregion

// #region Page

/** The Company Dashboard page (route /company-overview). */
export function CompanyOverviewPage() {
  const { user } = useAuth()
  const { can } = useRoles()
  // a Manager may not read roles (403), so no roles count instead of a false 0
  const showRoles = can('administration', 'view', 'roles')
  const branchesQuery = useBranches()
  const usersQuery = useCompanyUsers()
  const { data: roles = [] } = useCompanyRoles()
  const { pending: requests } = useRoleRequests()
  const { data: plan } = useCurrentSubscription()

  const branches = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data])
  const users = useMemo(() => (usersQuery.data ?? []).map(toCompanyUser), [usersQuery.data])
  const rows = useMemo(() => buildRows(branches, users, roles, requests), [branches, users, roles, requests])

  const active = rows.reduce((n, r) => n + r.active, 0)
  const pending = rows.reduce((n, r) => n + r.pending, 0)

  return (
    <DashboardLayout
      title={
        // "Hi, Jane Doe": the greeting lives here for whoever has this page (Accounting Dashboard then skips it)
        user?.name ? (
          <>
            Hi, <span className="font-semibold text-brand">{user.name}</span>
          </>
        ) : (
          'Hi'
        )
      }
      // same wording as Branch Dashboard; Individual accounts never reach this page, so they keep "your business"
      subtitle={
        <>
          Here's how <span className="font-semibold text-gray-800">{HEAD_OFFICE}</span> is doing today.
        </>
      }
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Company Dashboard' }]}
    >
      <PageState
        loading={branchesQuery.isLoading || usersQuery.isLoading}
        error={branchesQuery.error instanceof Error ? branchesQuery.error.message : null}
        onRetry={() => void branchesQuery.refetch()}
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatWidget
              label="Branches"
              value={branches.length}
              icon="diagram-flow-vertical"
              color="#6366f1"
              hint={limitHint(branches.length, plan?.branchesAccount, !!plan)}
            />
            <StatWidget
              label="Total staff"
              value={users.length}
              icon="users"
              color="#0ea5e9"
              hint={limitHint(users.length, plan?.companyUsersAccount, !!plan)}
            />
            <StatWidget label="Active staff" value={active} icon="circle-user-round" color="#10b981" hint="Signed up and switched on" />
            <StatWidget label="Invites pending" value={pending} icon="mail" color={PENDING_COLOR} hint="Have not set a password yet" />
            <StatWidget
              label="Role requests"
              value={requests.length}
              icon="key-round"
              color="#ef4444"
              hint={requests.length > 0 ? 'Waiting for your decision' : 'Nothing waiting'}
            />
          </div>

          <div className="grid items-start gap-4 xl:grid-cols-5">
            <div className="min-w-0 xl:col-span-3">
              <WaitingRequests limit={5} branchOf={(id) => (!id ? HEAD_OFFICE : (rows.find((r) => r.branchId === id)?.name ?? id))} />
            </div>
            <div className="min-w-0 xl:col-span-2">
              <BranchList rows={rows} showRoles={showRoles} />
            </div>
          </div>
        </div>
      </PageState>
    </DashboardLayout>
  )
}

// #endregion
