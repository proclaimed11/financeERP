/**
 * ==========================================================================================
 *  BRANCH PROFILE PAGE: one branch from the inside: its details, its staff and its roles
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link BranchProfilePage}: opened from Branches (/branches/:branchId); finds the branch ({@link useBranches})
 *   2. {@link DetailsCard}: name, Branch ID, region, district, created, with the key figures (users, active, roles)
 *   3. Users tab: only this branch's staff ({@link useCompanyUsers} with the branch: the server sends just them,
 *      ?branchId=); a row opens the user on the Users page.
 *      "Add user to this branch" opens {@link UserDialog} with this branch already chosen (its region filled in)
 *      and only this branch's roles
 *   4. Roles tab: only this branch's roles ({@link useRoleList}), plus its new-role requests still waiting
 *      ({@link useRoleRequests})
 *   5. "Enter branch" asks first ({@link branchSwitchAsk}, a pop-up), then the app works as that branch (Head Branch users)
 *   6. Edit branch reuses {@link BranchDialog}; every result shows as a toast ({@link notifySuccess} / {@link notifyError})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { Alert, Badge, Button, Text } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { PageState } from '../../../../components/pageState'
import { CustomTabs } from '../../../../components/customTabs'
import { TableTotals, type TableTotal } from '../../../../components/tableTotals'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { notifySuccess } from '../../../../utils/notify'
import { useBranches } from '../../../../api/branches'
import { toCompanyUser, useCompanyUserMutations, useCompanyUsers } from '../../../../api/users'
import { roleRequestInfo, useRoleList, useRoleRequests } from '../../../../api/roles'
import { usePageAccess } from '../../../auth/usePageAccess'
import { UserDialog, type Place, type RoleChoice, type UserInput } from '../users/userDialogs'
import { roleStyle, type CompanyUser } from '../users/usersData'
import type { Role } from '../roles/rolesData'
import { BranchDialog } from './branches'
import { useAuth } from '../../../../auth/authContext'
import { branchSwitchAsk, useBranchScope } from '../../../../api/branchScope'

// #region Helpers

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'

/** A date as "15 Dec 2026", or a dash. */
const day = (iso?: string | null) => (iso ? dayjs(iso).format('DD MMM YYYY') : '—')

/** An error's message, or a fallback. */
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

/** The two tabs. */
type Tab = 'users' | 'roles'

// #endregion

// #region Details card

/** One label / value pair in the details card. */
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.06em]">
        {label}
      </Text>
      <Text size="sm" fw={500} className="text-slate-800">
        {value || '—'}
      </Text>
    </div>
  )
}

/** The branch's details and its key figures. */
function DetailsCard({ branch, totals }: { branch: { branchId: string; region?: string | null; district?: string | null; createdAt?: string | null }; totals: TableTotal[] }) {
  return (
    <div className={`${CARD} p-4`}>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Detail label="Branch ID" value={branch.branchId} />
        <Detail label="Region" value={branch.region ?? ''} />
        <Detail label="District" value={branch.district ?? ''} />
        <Detail label="Created" value={day(branch.createdAt)} />
      </div>
      <div className="mt-4 border-t border-gray-100 pt-3">
        <TableTotals items={totals} />
      </div>
    </div>
  )
}

// #endregion

// #region Page

/** The branch profile page (Head Branch opens a branch from Branches). */
export function BranchProfilePage() {
  const { branchId = '' } = useParams()
  const navigate = useNavigate()
  const { canEdit } = usePageAccess('administration', 'branches')
  const { canCreate: canInvite } = usePageAccess('administration', 'users')

  const { data: branches = [], isLoading, error, refetch } = useBranches()
  // the server sends only this branch's users and roles (?branchId=); the filters below stay as a safety net
  const usersQuery = useCompanyUsers(branchId || undefined)
  const { roles, loading: rolesLoading } = useRoleList(branchId || undefined)
  const { pending: requests } = useRoleRequests()
  const { create } = useCompanyUserMutations()

  const { user } = useAuth()
  const scope = useBranchScope()
  // only a Head Branch user who is not already inside a branch can step into one
  const canEnter = !user?.branchId && !scope
  const [tab, setTab] = useState<Tab>('users')
  const [editing, setEditing] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)

  const branch = branches.find((b) => b.branchId === branchId) ?? null
  const users = useMemo(
    () => (usersQuery.data ?? []).map(toCompanyUser).filter((u) => u.branchId === branchId),
    [usersQuery.data, branchId],
  )
  const branchRoles = roles.filter((r) => r.branchId === branchId)
  const branchRequests = requests.filter((r) => roleRequestInfo(r).branchId === branchId)
  const roleChoices: RoleChoice[] = branchRoles.map((r) => ({ id: r.id, name: r.name, branchId: r.branchId, branch: r.branch }))
  // the only place offered: this branch, so the form starts with it chosen
  const places: Place[] = branch ? [{ branchId: branch.branchId, name: branch.branchName, region: branch.region ?? '' }] : []

  const totals: TableTotal[] = [
    { label: 'Users', value: users.length },
    { label: 'Active users', value: users.filter((u) => u.active).length, tone: 'good' },
    { label: 'Invites pending', value: users.filter((u) => !u.verified).length, tone: 'pending' },
    { label: 'Roles', value: branchRoles.length },
  ]

  /** Invites a user straight into this branch (the role picker only has this branch's roles). */
  const invite = async (input: UserInput) => {
    setInviteError(null)
    const { roleId, phone, position, ...rest } = input
    try {
      await create.mutateAsync({ ...rest, phoneNumber: phone, companyPosition: position, roleId })
      notifySuccess(`An invitation was sent to ${input.email}.`, 'User invited')
      setInviting(false)
    } catch (err) {
      setInviteError(messageOf(err, 'Could not invite the user.'))
    }
  }

  const userColumns: CustomTableColumn<CompanyUser>[] = [
    { accessor: 'name', header: 'User' },
    { accessor: 'email', header: 'Email' },
    {
      accessor: 'role',
      header: 'Role',
      render: (u) => (
        <Badge variant="light" color={roleStyle(u.role).color} radius="sm" size="sm">
          {u.role ?? 'No role'}
        </Badge>
      ),
      exportValue: (u) => u.role ?? 'No role',
    },
    {
      accessor: 'active',
      header: 'Status',
      render: (u) => (
        <Badge variant="light" color={u.active ? 'green' : 'gray'} radius="sm" size="sm">
          {u.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
      exportValue: (u) => (u.active ? 'Active' : 'Inactive'),
    },
    {
      accessor: 'verified',
      header: 'Invitation',
      render: (u) => (
        <Badge variant="light" color={u.verified ? 'green' : 'yellow'} radius="sm" size="sm">
          {u.verified ? 'Accepted' : 'Pending'}
        </Badge>
      ),
      exportValue: (u) => (u.verified ? 'Accepted' : 'Pending'),
    },
    { accessor: 'position', header: 'Position', exportValue: (u) => u.position || '—' },
    { accessor: 'created', header: 'Created', type: 'date' },
  ]

  const roleColumns: CustomTableColumn<Role>[] = [
    { accessor: 'name', header: 'Role' },
    {
      accessor: 'system',
      header: 'Type',
      render: (r) => (
        <Badge variant="light" color={r.system ? 'gray' : 'blue'} radius="sm" size="sm">
          {r.system ? 'Built-in' : 'Custom'}
        </Badge>
      ),
      exportValue: (r) => (r.system ? 'Built-in' : 'Custom'),
    },
    { accessor: 'permissions', header: 'Permissions', render: (r) => r.permissions.length, exportValue: (r) => r.permissions.length },
    { accessor: 'description', header: 'Description', exportValue: (r) => r.description || '—' },
    { accessor: 'created', header: 'Created', type: 'date' },
  ]

  return (
    <DashboardLayout
      title={branch?.branchName ?? 'Branch'}
      subtitle="Everything inside this branch: its details, staff and roles"
      breadcrumbs={[
        { label: 'Home', to: '/' },
        { label: 'Administration' },
        { label: 'Branches', to: '/branches' },
        { label: branch?.branchName ?? branchId },
      ]}
      actions={
        branch ? (
          <div className="flex gap-2">
            {canEnter && (
              <Button
                size="xs"
                variant="light"
                leftSection={<AppIcon name="map-pin" />}
                onClick={() => branchSwitchAsk.ask({ id: branch.branchId, name: branch.branchName })}
              >
                Enter branch
              </Button>
            )}
            {canEdit && (
              <Button size="xs" variant="default" leftSection={<AppIcon name="pencil" />} onClick={() => setEditing(true)}>
                Edit branch
              </Button>
            )}
            {canInvite && (
              <Button
                size="xs"
                leftSection={<AppIcon name="plus" />}
                disabled={roleChoices.length === 0}
                onClick={() => {
                  setInviteError(null)
                  setInviting(true)
                }}
              >
                Add user to this branch
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      <PageState loading={isLoading} error={error ? messageOf(error, 'Could not load the branch.') : null} onRetry={() => void refetch()}>
        {!branch ? (
          <Alert color="gray" variant="light" icon={<AppIcon name="map-pin" />}>
            <Text size="sm">
              This branch was not found. It may have been deleted. <Link to="/branches" className="text-brand underline">Back to branches</Link>
            </Text>
          </Alert>
        ) : (
          <div className="space-y-4">
            <DetailsCard branch={branch} totals={totals} />

            <div className={`${CARD} p-4`}>
              <div className="mb-3">
                <CustomTabs
                  ariaLabel="Branch sections"
                  className="w-fit p-0"
                  value={tab}
                  onChange={(value) => setTab(value as Tab)}
                  tabs={[
                    { value: 'users', label: `Users (${users.length})` },
                    { value: 'roles', label: `Roles (${branchRoles.length})` },
                  ]}
                />
              </div>

              {tab === 'users' ? (
                <CustomTable<CompanyUser>
                  size="md"
                  data={users}
                  columns={userColumns}
                  loading={usersQuery.isLoading}
                  searchInput
                  searchPlaceholder="Search name, email or position"
                  searchKeys={['name', 'email', 'position']}
                  defaultSort={{ accessor: 'name', direction: 'asc' }}
                  noRecordText="No users in this branch yet"
                  onRowClick={(u) => navigate(`/users?user=${u.id}`)}
                  exportCsv
                  exportFileName={`${branch.branchName} users`}
                  print
                  printTitle={`${branch.branchName}: users`}
                />
              ) : (
                <div className="space-y-3">
                  {branchRequests.length > 0 && (
                    <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />}>
                      <Text size="sm">
                        Waiting for approval: {branchRequests.map((r) => roleRequestInfo(r).roleName).join(', ')}.{' '}
                        <Link to="/roles" className="text-brand underline">
                          Decide on the Roles page
                        </Link>
                      </Text>
                    </Alert>
                  )}
                  <CustomTable<Role>
                    size="md"
                    data={branchRoles}
                    columns={roleColumns}
                    loading={rolesLoading}
                    searchInput
                    searchPlaceholder="Search role"
                    searchKeys={['name', 'description']}
                    defaultSort={{ accessor: 'name', direction: 'asc' }}
                    noRecordText="No roles in this branch"
                    onRowClick={(r) => navigate(`/roles?role=${r.id}`)}
                    exportCsv
                    exportFileName={`${branch.branchName} roles`}
                    print
                    printTitle={`${branch.branchName}: roles`}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </PageState>

      {/* key: a fresh form each time a dialog opens */}
      {branch && (
        <BranchDialog key={editing ? branch.branchId : 'closed'} edit={editing ? { mode: 'edit', branch } : null} onClose={() => setEditing(false)} />
      )}
      <UserDialog
        opened={inviting}
        user={null}
        roles={roleChoices}
        places={places}
        saving={create.isPending}
        serverError={inviteError}
        onClose={() => setInviting(false)}
        onSubmit={(input) => void invite(input)}
      />
    </DashboardLayout>
  )
}

// #endregion
