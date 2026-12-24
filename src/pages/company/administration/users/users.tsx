/**
 * ==========================================================================================
 *  USERS PAGE: the company's staff accounts, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link UsersPage}: loads the users and roles ({@link useCompanyUsers}, {@link useCompanyRoles}); when the company
 *      has branches, each role and user shows its branch ({@link useBranchName}), with a Branch column and filter
 *   2. A table with All / Active / Inactive tabs and the key figures beside them (invites pending); clicking a row opens {@link UserDrawerBody}
 *   3. New user: {@link UserDialog} sends an invitation email; the user sets their own password
 *   4. Edit: saves the details, then the role if it changed; Activate / Deactivate; Resend invitation
 *      (for users who have not set their password yet)
 *   5. Safety: you cannot deactivate yourself or the last active Admin ({@link blockReason}); only an Admin (Head
 *      Admin, or a Branch Admin for their own branch) may change a role or branch, and never their own
 *   6. After each action a toast pops up at the top right ({@link notifySuccess} / {@link notifyError})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Badge, Button, Drawer, Menu, Text } from '@mantine/core'
import { notifyError, notifyInfo, notifySuccess } from '../../../../utils/notify'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { TableTotals, type TableTotal } from '../../../../components/tableTotals'
import { PageState } from '../../../../components/pageState'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { CustomTabs } from '../../../../components/customTabs'
import { ContractConfirmDialog } from '../../loans/contractDialogs'
import { initials } from '../../applicants/applicantsData'
import { useAuth } from '../../../../auth/authContext'
import { toCompanyUser, useCompanyRoles, useCompanyUserMutations, useCompanyUsers } from '../../../../api/users'
import { HEAD_OFFICE, useBranchName, useBranches } from '../../../../api/branches'
import { useMyCompany } from '../../../../api/companies'
import { UserDialog, type Place, type RoleChoice, type UserInput } from './userDialogs'
import { roleStyle, type CompanyUser } from './usersData'
import { ADMIN_CODE } from '../roles/rolesContext'
import { usePageAccess } from '../../../auth/usePageAccess'
import { Can } from '../../../auth/requirePermission'

// #region Page settings

/** The white card around the table. */
const CARD = 'rounded-md bg-white shadow-card'

/** The table tabs. */
type TabKey = 'all' | 'active' | 'inactive'
/** Which dialog is open, and for which user. */
type DialogState = { kind: 'create' } | { kind: 'edit' | 'status' | 'resend'; id: string } | null

/** The empty-table text of each tab. */
const TAB_EMPTY: Record<TabKey, string> = {
  all: 'No users yet',
  active: 'No active users',
  inactive: 'No inactive users',
}

/** A readable message from an error. */
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

/** A date like "Dec 6, 2026", or a dash. */
const dateText = (iso: string) => (iso ? dayjs(iso).format('MMM D, YYYY') : '—')

// #endregion

// #region Small pieces

/** One label / value line in the drawer. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-right font-medium text-gray-800">{value || '—'}</span>
    </div>
  )
}

/** A small section heading in the drawer. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Text size="sm" fw={600} mb={4}>
      {children}
    </Text>
  )
}

/** The role badge (yellow "No role" when missing). */
function RoleBadge({ role }: { role: string | null }) {
  return (
    <Badge variant="light" color={role ? roleStyle(role).color : 'yellow'} radius="sm" size="sm">
      {role ?? 'No role'}
    </Badge>
  )
}

/** Active / Inactive. */
function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge variant="light" color={active ? 'green' : 'gray'} radius="sm" size="sm">
      {active ? 'Active' : 'Inactive'}
    </Badge>
  )
}

/** Whether the invited user has set their password: "Accepted", or an orange "Pending". */
function InvitationBadge({ verified }: { verified: boolean }) {
  return (
    <Badge variant={verified ? 'light' : 'outline'} color={verified ? 'gray' : 'orange'} radius="sm" size="sm">
      {verified ? 'Accepted' : 'Pending'}
    </Badge>
  )
}

/** A round avatar with the user's initials. */
function Avatar({ name, size = 'h-8 w-8 text-xs' }: { name: string; size?: string }) {
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-full bg-brand-subtle font-medium text-brand-dark ${size}`}>
      {initials(name)}
    </div>
  )
}

// #endregion

// #region User drawer

/** The props of the drawer. */
type DrawerProps = {
  user: CompanyUser
  blocked: string | null
  onEdit: (u: CompanyUser) => void
  onStatus: (u: CompanyUser) => void
  onResend: (u: CompanyUser) => void
}

/** The details of one user, with their actions. */
function UserDrawerBody({ user: u, blocked, onEdit, onStatus, onResend }: DrawerProps) {
  const tiles = [
    { label: 'Role', value: u.role ?? 'Not assigned' },
    { label: 'Position', value: u.position || '—' },
    { label: 'Invitation', value: u.verified ? 'Accepted' : 'Pending' },
  ]
  const place = [u.district, u.region, u.country].filter(Boolean).join(', ')

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Avatar name={u.name} size="h-14 w-14 text-lg" />
        <div className="min-w-0">
          <div className="text-base font-medium text-gray-800">{u.name}</div>
          <div className="text-xs text-gray-500">{u.email}</div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <RoleBadge role={u.role} />
            <StatusBadge active={u.active} />
            {!u.verified && <InvitationBadge verified={false} />}
          </div>
        </div>
      </div>

      {!u.verified && (
        <Alert color="orange" variant="light" icon={<AppIcon name="mail" />}>
          <Text size="sm">This user has not accepted the invitation yet, so they cannot sign in. You can send it again.</Text>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-md bg-gray-50 px-4 py-3">
            <div className="text-xs text-gray-500">{t.label}</div>
            <div className="text-base font-medium text-gray-800">{t.value}</div>
          </div>
        ))}
      </div>

      <div>
        <SectionTitle>User details</SectionTitle>
        <Field label="Email" value={u.email} />
        <Field label="Phone" value={u.phone} />
        <Field label="Location" value={place} />
        <Field label="Approval level" value={u.role ? roleStyle(u.role).level : ''} />
        {u.branchId && <Field label="Branch" value={u.branch} />}
        <Field label="Created" value={dateText(u.created)} />
      </div>

      {blocked && (
        <Alert color="gray" variant="light" icon={<AppIcon name="lock-keyhole" />}>
          <Text size="sm">{blocked}</Text>
        </Alert>
      )}

      <Can area="administration" page="users" action="edit">
        <div className="flex flex-wrap gap-2">
          <Button size="xs" leftSection={<AppIcon name="pencil" />} onClick={() => onEdit(u)}>
            Edit
          </Button>
          {!u.verified && (
            <Button size="xs" variant="default" leftSection={<AppIcon name="send" />} onClick={() => onResend(u)}>
              Resend invitation
            </Button>
          )}
          <Button
            size="xs"
            color={u.active ? 'red' : undefined}
            variant="light"
            disabled={u.active && !!blocked}
            leftSection={<AppIcon name={u.active ? 'user-round-x' : 'circle-check'} />}
            onClick={() => onStatus(u)}
          >
            {u.active ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      </Can>
    </div>
  )
}

// #endregion

// #region Page

/** The Users page. */
export function UsersPage() {
  const [params, setParams] = useSearchParams()
  const { user: me } = useAuth()

  const usersQuery = useCompanyUsers()
  const rolesQuery = useCompanyRoles()
  const { create, update, setRole, setActive, resendInvitation } = useCompanyUserMutations()

  const [tab, setTab] = useState<TabKey>('all')
  const [dialog, setDialog] = useState<DialogState>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const { canCreate, canEdit } = usePageAccess('administration', 'users')

  const hasBranches = (rolesQuery.data ?? []).some((r) => !!r.branchId)
  const branchName = useBranchName(hasBranches)
  const roles: RoleChoice[] = (rolesQuery.data ?? []).map((r) => ({
    id: r.id,
    name: r.roleName,
    branchId: r.branchId ?? null,
    branch: branchName(r.branchId),
  }))
  // where a new user can work: Head Branch (if its roles are listed) then each branch that has roles, each with its region
  const { data: branchList } = useBranches(hasBranches)
  const { data: company } = useMyCompany(hasBranches)
  const places: Place[] = !hasBranches
    ? []
    : [...new Set(roles.map((r) => r.branchId))]
        .map((id) => ({
          branchId: id,
          name: id ? branchName(id) : HEAD_OFFICE,
          region: (id ? branchList?.find((b) => b.branchId === id)?.region : company?.region) ?? '',
        }))
        .sort((a, b) => (a.branchId === null ? -1 : b.branchId === null ? 1 : a.name.localeCompare(b.name)))
  const roleOptions = [...new Set(roles.map((r) => r.name))].map((n) => ({ value: n, label: n }))
  const branchOptions = [...new Set(roles.map((r) => r.branch))].map((b) => ({ value: b, label: b }))
  const users = useMemo(() => (usersQuery.data ?? []).map(toCompanyUser), [usersQuery.data])

  const active = users.filter((u) => u.active)
  const inactive = users.filter((u) => !u.active)
  const pending = users.filter((u) => !u.verified)
  const tabData: Record<TabKey, CompanyUser[]> = { all: users, active, inactive }

  // the key figures beside the tabs (they replace the stat cards); counts the tabs already show are left out
  const totals: TableTotal[] = [{ label: 'Invites pending', value: pending.length, tone: 'pending' }]

  const isMe = (u: CompanyUser) => !!me && (u.id === me.userId || u.email.toLowerCase() === me.email.toLowerCase())
  const activeAdmins = active.filter((u) => u.roleCode === ADMIN_CODE)

  /** Why a user cannot be deactivated (yourself, or the last active Admin), or null. */
  const blockReason = (u: CompanyUser): string | null => {
    if (isMe(u)) return 'You cannot deactivate your own account.'
    if (u.roleCode === ADMIN_CODE && u.active && activeAdmins.length <= 1) return 'This is the last active Admin, so it cannot be deactivated.'
    return null
  }

  // /users?user=<id> opens the drawer for that user
  const userParam = params.get('user')
  const selected = userParam ? (users.find((u) => u.id === userParam) ?? null) : null
  const openView = (id: string) => setParams({ user: id }, { replace: true })
  const closeView = () => setParams({}, { replace: true })

  const dialogUser = dialog && dialog.kind !== 'create' ? users.find((u) => u.id === dialog.id) : undefined

  /** Opens a dialog with no old error. */
  const open = (next: DialogState) => {
    setDialogError(null)
    setDialog(next)
  }

  /** New user: invite; Edit: save the details, then the role if it changed. */
  const save = async (input: UserInput) => {
    setDialogError(null)
    const { roleId, phone, position, reason, ...rest } = input
    const details = { ...rest, phoneNumber: phone, companyPosition: position }
    try {
      if (dialog?.kind === 'create') {
        await create.mutateAsync({ ...details, roleId })
        notifySuccess(`An invitation was sent to ${input.email}.`, 'User invited')
      } else if (dialogUser) {
        await update.mutateAsync({ id: dialogUser.id, details })
        const name = `${input.firstName} ${input.lastName}`
        if (roleId !== dialogUser.roleId) {
          // v5: usually a request that waits for approval; applied at once only when no one else can approve
          const result = await setRole.mutateAsync({ id: dialogUser.id, roleId, reason })
          if (result.applied) notifySuccess(`${name} was updated, including the new role.`, 'User updated')
          else notifyInfo(`${name}'s details were saved. The new role was sent for approval.`, 'Role change requested')
        } else {
          notifySuccess(`${name} was updated.`, 'User updated')
        }
      }
      setDialog(null)
    } catch (err) {
      setDialogError(messageOf(err, 'Could not save the user.'))
    }
  }

  /** Activates or deactivates the user in the open dialog. */
  const toggleStatus = async () => {
    if (!dialogUser || (dialogUser.active && blockReason(dialogUser))) return
    try {
      await setActive.mutateAsync({ id: dialogUser.id, active: !dialogUser.active })
      notifyInfo(
        `${dialogUser.name} was ${dialogUser.active ? 'deactivated and can no longer sign in' : 'activated'}.`,
        dialogUser.active ? 'User deactivated' : 'User activated',
      )
    } catch (err) {
      notifyError(messageOf(err, 'Could not change the status.'))
    }
    setDialog(null)
  }

  /** Emails the invitation again. */
  const resend = async () => {
    if (!dialogUser) return
    try {
      await resendInvitation.mutateAsync(dialogUser.id)
      notifySuccess(`The invitation was sent again to ${dialogUser.email}.`, 'Invitation sent')
    } catch (err) {
      notifyError(messageOf(err, 'Could not resend the invitation.'))
    }
    setDialog(null)
  }

  /** The drawer buttons close the drawer first, then open the dialog. */
  const fromDrawer = (kind: 'edit' | 'status' | 'resend', u: CompanyUser) => {
    closeView()
    open({ kind, id: u.id })
  }

  const saving = create.isPending || update.isPending || setRole.isPending

  /** The table columns. */
  const columns: CustomTableColumn<CompanyUser>[] = [
    // the person: avatar and name only (tables.md: one value per cell; the email has its own column)
    {
      accessor: 'name',
      header: 'User',
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={u.name} />
          <Text size="sm" fw={500} className="whitespace-nowrap">
            {u.name}
          </Text>
        </div>
      ),
      exportValue: (u) => u.name,
    },
    { accessor: 'email', header: 'Email', exportValue: (u) => u.email },
    {
      accessor: 'active',
      header: 'Status',
      render: (u) => <StatusBadge active={u.active} />,
      exportValue: (u) => (u.active ? 'Active' : 'Inactive'),
    },
    {
      accessor: 'verified',
      header: 'Invitation',
      render: (u) => <InvitationBadge verified={u.verified} />,
      exportValue: (u) => (u.verified ? 'Accepted' : 'Pending'),
    },
    {
      accessor: 'role',
      header: 'Role',
      render: (u) => <RoleBadge role={u.role} />,
      exportValue: (u) => u.role ?? 'No role',
    },
    // only when the company has branches: head office or the branch the user works in
    ...(hasBranches
      ? [{ accessor: 'branch', header: 'Branch', exportValue: (u: CompanyUser) => u.branch } as CustomTableColumn<CompanyUser>]
      : []),
    { accessor: 'position', header: 'Position', exportValue: (u) => u.position || '—' },
    { accessor: 'created', header: 'Created', type: 'date' },
    {
      // the ⋮ menu holds every action; "id" is only used as the accessor
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (u) => {
        const blocked = blockReason(u)
        return (
          // stop the click so the row doesn't also open the drawer
          <div onClick={(e) => e.stopPropagation()}>
            <Menu position="bottom-end" shadow="md" width={230}>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Actions for ${u.name}`}>
                  <AppIcon name="ellipsis-vertical" />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {canEdit && (
                  <Menu.Item fw={500} leftSection={<AppIcon name="pencil" />} onClick={() => open({ kind: 'edit', id: u.id })}>
                    Edit user
                  </Menu.Item>
                )}
                {canEdit && !u.verified && (
                  <Menu.Item leftSection={<AppIcon name="send" />} onClick={() => open({ kind: 'resend', id: u.id })}>
                    Resend invitation
                  </Menu.Item>
                )}
                <Menu.Item leftSection={<AppIcon name="eye" />} onClick={() => openView(u.id)}>
                  View details
                </Menu.Item>
                {canEdit && (
                  <>
                    <Menu.Divider />
                    <Menu.Item
                      color={u.active ? 'red' : undefined}
                      disabled={u.active && !!blocked}
                      leftSection={<AppIcon name={u.active ? 'user-round-x' : 'circle-check'} />}
                      onClick={() => open({ kind: 'status', id: u.id })}
                    >
                      {u.active ? (blocked ? 'Cannot deactivate' : 'Deactivate user') : 'Activate user'}
                    </Menu.Item>
                  </>
                )}
              </Menu.Dropdown>
            </Menu>
          </div>
        )
      },
    },
  ]

  const loading = usersQuery.isLoading || rolesQuery.isLoading
  const loadError = usersQuery.error ?? rolesQuery.error
  /** Loads the users and roles again. */
  const retry = () => {
    void usersQuery.refetch()
    void rolesQuery.refetch()
  }

  return (
    <DashboardLayout
      title="Users"
      subtitle="Staff who can sign in to the system"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Administration' }, { label: 'Users' }]}
      actions={
        canCreate ? (
          <Button size="xs" disabled={roles.length === 0} leftSection={<AppIcon name="plus" />} onClick={() => open({ kind: 'create' })}>
            New user
          </Button>
        ) : undefined
      }
    >
      <PageState loading={loading} error={loadError ? messageOf(loadError, 'Could not load the users.') : null} onRetry={retry}>
        <div className="space-y-4">
          {/* the table in a plain card; the key figures sit beside the tabs */}
          <div className={`${CARD} p-4`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <CustomTabs
                ariaLabel="User filters"
                className="w-fit p-0"
                value={tab}
                onChange={(value) => setTab(value as TabKey)}
                tabs={[
                  { value: 'all', label: `All (${users.length})` },
                  { value: 'active', label: `Active (${active.length})` },
                  { value: 'inactive', label: `Inactive (${inactive.length})` },
                ]}
              />
              <TableTotals items={totals} />
            </div>

            <CustomTable<CompanyUser>
              size="md"
              data={tabData[tab]}
              columns={columns}
              searchInput
              searchPlaceholder="Search name, email or position"
              searchKeys={['name', 'email', 'position']}
              filters={hasBranches ? { role: roleOptions, branch: branchOptions, created: 'date' } : { role: roleOptions, created: 'date' }}
              defaultSort={{ accessor: 'name', direction: 'asc' }}
              noRecordText={TAB_EMPTY[tab]}
              onRowClick={(row) => openView(row.id)}
              exportCsv
              exportFileName="users"
              print
              printTitle="Users"
            />
          </div>
        </div>
      </PageState>

      {/* user drawer */}
      <Drawer opened={!!selected} onClose={closeView} position="right" size="lg" title={selected?.name ?? ''}>
        {selected && (
          <UserDrawerBody
            user={selected}
            blocked={blockReason(selected)}
            onEdit={(u) => fromDrawer('edit', u)}
            onStatus={(u) => fromDrawer('status', u)}
            onResend={(u) => fromDrawer('resend', u)}
          />
        )}
      </Drawer>

      <UserDialog
        opened={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        user={dialog?.kind === 'edit' ? (dialogUser ?? null) : null}
        roles={roles}
        places={places}
        saving={saving}
        // nobody can change their own role or branch (backend: 403), and only an Admin may change anyone's
        roleLockedReason={
          dialogUser && me?.email && dialogUser.email.toLowerCase() === me.email.toLowerCase()
            ? 'You cannot change your own role or branch. Another admin can.'
            : dialogUser && me?.roleCode !== ADMIN_CODE
              ? 'Only an Admin can change a user\'s role or branch.'
              : null
        }
        serverError={dialogError}
        onClose={() => setDialog(null)}
        onSubmit={save}
      />

      <ContractConfirmDialog
        opened={dialog?.kind === 'status' && !!dialogUser}
        title={dialogUser?.active ? 'Deactivate user' : 'Activate user'}
        message={
          dialogUser?.active
            ? `Deactivate ${dialogUser.name}? They will no longer be able to sign in. Their past records stay as they are.`
            : `Activate ${dialogUser?.name ?? 'this user'}? They will be able to sign in again.`
        }
        confirmLabel={dialogUser?.active ? 'Deactivate' : 'Activate'}
        onClose={() => setDialog(null)}
        onConfirm={toggleStatus}
      />

      <ContractConfirmDialog
        opened={dialog?.kind === 'resend' && !!dialogUser}
        title="Resend invitation"
        message={`Send the invitation email to ${dialogUser?.email ?? 'this user'} again? It holds a new 6-digit code, valid for 5 minutes.`}
        confirmLabel="Resend"
        onClose={() => setDialog(null)}
        onConfirm={resend}
      />
    </DashboardLayout>
  )
}

// #endregion
