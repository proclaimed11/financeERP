/**
 * ==========================================================================================
 *  USERS PAGE: the company's staff accounts, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link UsersPage}: loads the users and roles ({@link useCompanyUsers}, {@link useCompanyRoles})
 *   2. Stat widgets and a table with All / Active / Inactive tabs; clicking a row opens {@link UserDrawerBody}
 *   3. New user: {@link UserDialog} sends an invitation email; the user sets their own password
 *   4. Edit: saves the details, then the role if it changed; Activate / Deactivate; Resend invitation
 *      (for users who have not set their password yet)
 *   5. Safety: you cannot deactivate yourself or the last active Admin ({@link blockReason})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Badge, Button, Drawer, Menu, Text } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { StatWidget } from '../../../../components/statsWidgets'
import { PageState } from '../../../../components/pageState'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { CustomTabs } from '../../../../components/customTabs'
import { ContractConfirmDialog } from '../../loans/contractDialogs'
import { initials } from '../../applicants/applicantsData'
import { useAuth } from '../../../../auth/authContext'
import { toCompanyUser, useCompanyRoles, useCompanyUserMutations, useCompanyUsers } from '../../../../api/users'
import { UserDialog, type UserInput } from './userDialogs'
import { ROLE_STYLE, roleStyle, type CompanyUser } from './usersData'
import { usePageAccess } from '../../../auth/usePageAccess'
import { Can } from '../../../auth/requirePermission'

// #region Page settings

/** The white card around the table. */
const CARD = 'rounded-md bg-white shadow-card'

/** The table tabs. */
type TabKey = 'all' | 'active' | 'inactive'
/** A banner above the table after an action. */
type Notice = { text: string; color: 'green' | 'blue' | 'red' } | null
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

/** Active / Inactive, plus "Invite pending" for a user who has not set a password yet. */
function StatusBadges({ user: u }: { user: CompanyUser }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant="light" color={u.active ? 'green' : 'gray'} radius="sm" size="sm">
        {u.active ? 'Active' : 'Inactive'}
      </Badge>
      {!u.verified && (
        <Badge variant="outline" color="orange" radius="sm" size="sm">
          Invite pending
        </Badge>
      )}
    </div>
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
            <StatusBadges user={u} />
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
  const [notice, setNotice] = useState<Notice>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const { canCreate, canEdit } = usePageAccess('administration', 'users')

  // success banners fade away on their own
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 9000)
    return () => clearTimeout(t)
  }, [notice])

  const roles = useMemo(() => (rolesQuery.data ?? []).map((r) => ({ id: r.id, name: r.roleName })), [rolesQuery.data])
  const roleOptions = roles.map((r) => ({ value: r.name, label: r.name }))
  const users = useMemo(() => (usersQuery.data ?? []).map(toCompanyUser), [usersQuery.data])

  const active = users.filter((u) => u.active)
  const inactive = users.filter((u) => !u.active)
  const pending = users.filter((u) => !u.verified)
  const tabData: Record<TabKey, CompanyUser[]> = { all: users, active, inactive }

  // `color` is the icon colour
  const stats = [
    { label: 'Total Users', value: users.length, icon: 'users', color: '#45bdfc' },
    { label: 'Active Users', value: active.length, icon: 'circle-check', color: 'var(--app-brand)' },
    { label: 'Inactive Users', value: inactive.length, icon: 'circle-x', color: '#ef4444' },
    { label: 'Invites Pending', value: pending.length, icon: 'mail', color: '#f59e0b' },
  ]

  const isMe = (u: CompanyUser) => !!me && (u.id === me.userId || u.email.toLowerCase() === me.email.toLowerCase())
  const activeAdmins = active.filter((u) => u.role === 'Admin')

  /** Why a user cannot be deactivated (yourself, or the last active Admin), or null. */
  const blockReason = (u: CompanyUser): string | null => {
    if (isMe(u)) return 'You cannot deactivate your own account.'
    if (u.role === 'Admin' && u.active && activeAdmins.length <= 1) return 'This is the last active Admin, so it cannot be deactivated.'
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
    const { roleId, phone, position, ...rest } = input
    const details = { ...rest, phoneNumber: phone, companyPosition: position }
    try {
      if (dialog?.kind === 'create') {
        await create.mutateAsync({ ...details, roleId })
        setNotice({ color: 'green', text: `An invitation was sent to ${input.email}.` })
      } else if (dialogUser) {
        await update.mutateAsync({ id: dialogUser.id, details })
        if (roleId !== dialogUser.roleId) await setRole.mutateAsync({ id: dialogUser.id, roleId })
        setNotice({ color: 'green', text: `${input.firstName} ${input.lastName} was updated.` })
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
      setNotice({
        color: 'blue',
        text: `${dialogUser.name} was ${dialogUser.active ? 'deactivated and can no longer sign in' : 'activated'}.`,
      })
    } catch (err) {
      setNotice({ color: 'red', text: messageOf(err, 'Could not change the status.') })
    }
    setDialog(null)
  }

  /** Emails the invitation again. */
  const resend = async () => {
    if (!dialogUser) return
    try {
      await resendInvitation.mutateAsync(dialogUser.id)
      setNotice({ color: 'green', text: `The invitation was sent again to ${dialogUser.email}.` })
    } catch (err) {
      setNotice({ color: 'red', text: messageOf(err, 'Could not resend the invitation.') })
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
    {
      accessor: 'name',
      header: 'User',
      render: (u) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={u.name} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-gray-800">{u.name}</div>
            <div className="truncate text-xs text-gray-500">{u.email}</div>
          </div>
        </div>
      ),
      exportValue: (u) => `${u.name} (${u.email})`,
    },
    {
      accessor: 'role',
      header: 'Role',
      render: (u) => (
        <div>
          <RoleBadge role={u.role} />
          {u.role && u.role in ROLE_STYLE && <div className="mt-0.5 text-[11px] text-gray-500">{roleStyle(u.role).level}</div>}
        </div>
      ),
      exportValue: (u) => u.role ?? 'No role',
    },
    {
      accessor: 'position',
      header: 'Position',
      render: (u) => <span className={`text-sm ${u.position ? 'text-gray-800' : 'text-gray-400'}`}>{u.position || '—'}</span>,
    },
    {
      accessor: 'active',
      header: 'Status',
      sortable: false,
      render: (u) => <StatusBadges user={u} />,
      exportValue: (u) => `${u.active ? 'Active' : 'Inactive'}${u.verified ? '' : ', invite pending'}`,
    },
    { accessor: 'created', header: 'Created', type: 'date' },
    {
      // the ⋮ menu holds every action; "id" is only used as the accessor
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      width: 80,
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
          {notice && (
            <Alert
              color={notice.color}
              variant="light"
              withCloseButton
              onClose={() => setNotice(null)}
              icon={<AppIcon name={notice.color === 'green' ? 'circle-check' : notice.color === 'red' ? 'circle-x' : 'info'} />}
            >
              <Text size="sm">{notice.text}</Text>
            </Alert>
          )}

          {/* row 1: key numbers */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((s) => (
              <StatWidget key={s.label} {...s} />
            ))}
          </div>

          {/* row 2: table in a plain card */}
          <div className={`${CARD} p-4`}>
            <div className="mb-3">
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
            </div>

            <CustomTable<CompanyUser>
              size="md"
              data={tabData[tab]}
              columns={columns}
              searchInput
              searchPlaceholder="Search name, email or position"
              searchKeys={['name', 'email', 'position']}
              filters={{ role: roleOptions, created: 'date' }}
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
        saving={saving}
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
