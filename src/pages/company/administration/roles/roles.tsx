/**
 * ==========================================================================================
 *  ROLES PAGE: the company's roles and what each may do, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RolesPage}: loads the roles with their permissions ({@link useRoleList}) and the users
 *      ({@link useCompanyUsers}) to count who has each role
 *   2. Stat widgets and a table; clicking a row opens {@link RoleDrawerBody} (permissions and members)
 *   3. New / Edit: {@link RoleDialog} saves the name, description and permissions ({@link useRoleMutations})
 *   4. Safety: Admin cannot be renamed or deleted; a role with users, or used by an approval level, cannot be
 *      deleted ({@link deleteBlockReason})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Badge, Button, Drawer, Menu, Text } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { StatWidget } from '../../../../components/statsWidgets'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { PageState } from '../../../../components/pageState'
import { ContractConfirmDialog } from '../../loans/contractDialogs'
import { useRoleList, useRoleMutations } from '../../../../api/roles'
import { useRoleUsage } from '../../../../api/approvalHierarchy'
import { toCompanyUser, useCompanyUsers } from '../../../../api/users'
import { usePageAccess } from '../../../auth/usePageAccess'
import type { CompanyUser } from '../users/usersData'
import { RoleDialog, type RoleInput } from './roleDialogs'
import { PERMISSION_GROUPS, REAL_ACTIONS, groupLabel, realActionLabel, type Role } from './rolesData'

// #region Page settings and rules

/** The white card around the table. */
const CARD = 'rounded-md bg-white shadow-card'

/** A banner above the table after an action. */
type Notice = { text: string; color: 'green' | 'blue' | 'red' } | null
/** Which dialog is open, and for which role. */
type DialogState = { kind: 'create' } | { kind: 'edit' | 'delete'; id: string } | null

/** A role with its counts. usedBy: the approval levels that ask for this role by name. */
type Row = Role & { userCount: number; permissionCount: number; areaCount: number; usedBy: string[] }

/** The permission groups a role touches, each with its actions in column order. */
function grouped(permissions: string[]): { page: string; actions: string[] }[] {
  const byPage = new Map<string, string[]>()
  for (const p of permissions) {
    const [page, action] = p.split(':')
    if (!page || !action) continue
    byPage.set(page, [...(byPage.get(page) ?? []), action])
  }
  const order = [...PERMISSION_GROUPS.map((g) => g.page), ...[...byPage.keys()].filter((k) => !PERMISSION_GROUPS.some((g) => g.page === k))]
  return order
    .filter((page) => byPage.has(page))
    .map((page) => ({
      page,
      actions: REAL_ACTIONS.map((a) => a.key).filter((a) => byPage.get(page)!.includes(a)),
    }))
}

/** Why the name cannot change: the built-in role, or an approval level keeps the role's name. */
function nameLockReason(r: Row): string | null {
  if (r.system) return `${r.name} is a built-in role, so its name stays fixed.`
  if (r.usedBy.length > 0) {
    return `Used by ${r.usedBy.join(', ')}. Change ${r.usedBy.length === 1 ? 'that level' : 'those levels'} on the Approval Hierarchy page first.`
  }
  return null
}

/** Why the role cannot be deleted, or null. */
function deleteBlockReason(r: Row): string | null {
  if (r.system) return `${r.name} is a built-in role and cannot be deleted.`
  if (r.usedBy.length > 0) return nameLockReason(r)
  if (r.userCount > 0) return `${r.userCount} ${r.userCount === 1 ? 'user has' : 'users have'} this role. Move them to another role first.`
  return null
}

// #endregion

// #region Small pieces

/** One label / value line in the drawer. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-right font-medium text-gray-800">{value}</span>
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

// #endregion

// #region Role drawer

/** The props of the drawer. */
type DrawerProps = {
  row: Row
  members: CompanyUser[]
  canEdit: boolean
  canDelete: boolean
  onEdit: (r: Row) => void
  onDelete: (r: Row) => void
}

/** The details of one role: what it may do and who has it. */
function RoleDrawerBody({ row: r, members, canEdit, canDelete, onEdit, onDelete }: DrawerProps) {
  const navigate = useNavigate()
  const blocked = deleteBlockReason(r)
  const groups = grouped(r.permissions)

  const tiles = [
    { label: 'Users', value: String(r.userCount) },
    { label: 'Permissions', value: String(r.permissionCount) },
    { label: 'Approval levels', value: String(r.usedBy.length) },
  ]

  return (
    <div className="space-y-6">
      {r.created && (
        <Text size="xs" c="dimmed">
          Created {dayjs(r.created).format('MMM D, YYYY')}
          {r.system ? ' · Built-in role' : ''}
        </Text>
      )}

      {r.description && (
        <Text size="sm" c="dimmed">
          {r.description}
        </Text>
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
        <SectionTitle>What this role can do</SectionTitle>
        {groups.length === 0 ? (
          <div className="mt-2 rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
            No permissions yet.
          </div>
        ) : (
          <ul className="mt-2 space-y-2">
            {groups.map((g) => (
              <li key={g.page} className="flex items-start justify-between gap-3 rounded-md border border-gray-200 px-3 py-2.5">
                <span className="text-sm font-medium text-gray-800">{groupLabel(g.page)}</span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {g.actions.map((a) => (
                    <Badge key={a} variant="light" color="brand" radius="sm" size="sm">
                      {realActionLabel(a)}
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <SectionTitle>{`Users with this role (${members.length})`}</SectionTitle>
        {members.length === 0 ? (
          <div className="mt-2 rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
            No user has this role yet.
          </div>
        ) : (
          <ul className="mt-2 space-y-2">
            {members.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-gray-800">{u.name}</div>
                  <div className="truncate text-xs text-gray-500">{u.email}</div>
                </div>
                <Badge variant="light" color={u.active ? 'green' : 'gray'} radius="sm" size="sm">
                  {u.active ? 'Active' : 'Inactive'}
                </Badge>
                <Button size="compact-xs" variant="subtle" color="brand" onClick={() => navigate(`/users?user=${u.id}`)}>
                  View
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <SectionTitle>Role details</SectionTitle>
        <Field label="Role name" value={r.name} />
        <Field label="Approval levels" value={r.usedBy.length > 0 ? r.usedBy.join(', ') : 'None'} />
      </div>

      {blocked && (
        <Alert color="gray" variant="light" icon={<AppIcon name="lock-keyhole" />}>
          <Text size="sm">{blocked}</Text>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <Button size="xs" leftSection={<AppIcon name="pencil" />} onClick={() => onEdit(r)}>
            Edit
          </Button>
        )}
        {canDelete && (
          <Button size="xs" color="red" variant="light" disabled={!!blocked} leftSection={<AppIcon name="trash" />} onClick={() => onDelete(r)}>
            Delete
          </Button>
        )}
      </div>
    </div>
  )
}

// #endregion

// #region Page

/** The Roles page. */
export function RolesPage() {
  const [params, setParams] = useSearchParams()

  const { roles, loading, error, refetch } = useRoleList()
  const usersQuery = useCompanyUsers()
  const { create, update, remove: removeRole, catalogue, catalogueReady } = useRoleMutations()
  // which approval levels ask for each role (sample data until the approval hierarchy has its API)
  const { usage } = useRoleUsage()

  const [dialog, setDialog] = useState<DialogState>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const { canCreate, canEdit, canDelete } = usePageAccess('administration', 'roles')

  // success banners fade away on their own
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 9000)
    return () => clearTimeout(t)
  }, [notice])

  const users = useMemo(() => (usersQuery.data ?? []).map(toCompanyUser), [usersQuery.data])
  /** The users who have this role. */
  const usersWith = (roleId: string) => users.filter((u) => u.roleId === roleId)

  const rows: Row[] = roles.map((r) => ({
    ...r,
    userCount: usersWith(r.id).length,
    permissionCount: r.permissions.length,
    areaCount: grouped(r.permissions).length,
    usedBy: usage[r.name.trim()] ?? [],
  }))

  const withoutRole = users.filter((u) => !u.roleId).length
  const custom = rows.filter((r) => !r.system).length

  // `color` is the icon colour
  const stats = [
    { label: 'Total Roles', value: rows.length, icon: 'key-round', color: '#45bdfc' },
    { label: 'Custom Roles', value: custom, icon: 'pencil', color: '#8e44ad' },
    { label: 'Users Without A Role', value: withoutRole, icon: 'users', color: '#e08a1e' },
  ]

  // /roles?role=<id> opens the drawer for that role
  const roleParam = params.get('role')
  const selected = roleParam ? (rows.find((r) => r.id === roleParam) ?? null) : null
  const openView = (id: string) => setParams({ role: id }, { replace: true })
  const closeView = () => setParams({}, { replace: true })

  const dialogRow = dialog && dialog.kind !== 'create' ? rows.find((r) => r.id === dialog.id) : undefined

  /** New role: create it with its permissions; Edit: save the name, description and permissions. */
  const save = async (input: RoleInput) => {
    try {
      if (dialog?.kind === 'create') {
        await create.mutateAsync(input)
        setNotice({ color: 'green', text: `Role ${input.name} was created.` })
      } else if (dialogRow) {
        await update.mutateAsync({
          ...input,
          id: dialogRow.id,
          system: dialogRow.system,
          // a locked name (built-in, or used by an approval level) is never changed
          name: nameLockReason(dialogRow) ? dialogRow.name : input.name,
        })
        setNotice({
          color: 'green',
          text: `Role ${dialogRow.name} was updated. People with this role see the change after they refresh the page.`,
        })
      }
      setDialog(null)
    } catch (err) {
      setNotice({ color: 'red', text: err instanceof Error ? err.message : 'Could not save the role.' })
    }
  }

  /** Deletes the role in the open dialog. */
  const remove = async () => {
    if (!dialogRow || deleteBlockReason(dialogRow)) return
    try {
      await removeRole.mutateAsync(dialogRow.id)
      setNotice({ color: 'blue', text: `Role ${dialogRow.name} was deleted.` })
      if (selected?.id === dialogRow.id) closeView()
    } catch (err) {
      setNotice({ color: 'red', text: err instanceof Error ? err.message : 'Could not delete the role.' })
    }
    setDialog(null)
  }

  /** The drawer buttons close the drawer first, then open the dialog. */
  const fromDrawer = (kind: 'edit' | 'delete', r: Row) => {
    closeView()
    setDialog({ kind, id: r.id })
  }

  /** The table columns. */
  const columns: CustomTableColumn<Row>[] = [
    {
      accessor: 'name',
      header: 'Role',
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-gray-800">{r.name}</span>
            {r.system && (
              <Badge variant="light" color="gray" radius="sm" size="xs" tt="none">
                Built-in
              </Badge>
            )}
          </div>
          {r.description && <div className="max-w-[320px] truncate text-xs text-gray-500">{r.description}</div>}
        </div>
      ),
      exportValue: (r) => (r.description ? `${r.name} (${r.description})` : r.name),
    },
    {
      accessor: 'permissionCount',
      header: 'Permissions',
      render: (r) => (
        <div>
          <div className="whitespace-nowrap text-sm text-gray-800">
            {r.permissionCount} {r.permissionCount === 1 ? 'permission' : 'permissions'}
          </div>
          <div className="whitespace-nowrap text-xs text-gray-500">
            {r.areaCount} of {PERMISSION_GROUPS.length} areas
          </div>
        </div>
      ),
      exportValue: (r) => r.permissionCount,
    },
    {
      accessor: 'userCount',
      header: 'Users',
      render: (r) => <span className="text-sm text-gray-800">{r.userCount}</span>,
      exportValue: (r) => r.userCount,
    },
    { accessor: 'created', header: 'Created', type: 'date' },
    {
      // the ⋮ menu holds every action; "id" is only used as the accessor
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      width: 80,
      render: (r) => {
        const blocked = deleteBlockReason(r)
        return (
          // stop the click so the row doesn't also open the drawer
          <div onClick={(e) => e.stopPropagation()}>
            <Menu position="bottom-end" shadow="md" width={230}>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Actions for ${r.name}`}>
                  <AppIcon name="ellipsis-vertical" />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {canEdit && (
                  <Menu.Item fw={500} leftSection={<AppIcon name="pencil" />} onClick={() => setDialog({ kind: 'edit', id: r.id })}>
                    Edit role
                  </Menu.Item>
                )}
                <Menu.Item leftSection={<AppIcon name="eye" />} onClick={() => openView(r.id)}>
                  View details
                </Menu.Item>
                {canDelete && (
                  <>
                    <Menu.Divider />
                    <Menu.Item
                      color="red"
                      disabled={!!blocked}
                      leftSection={<AppIcon name="trash" />}
                      onClick={() => setDialog({ kind: 'delete', id: r.id })}
                    >
                      {blocked ? 'Cannot delete' : 'Delete role'}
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

  return (
    <DashboardLayout
      title="Roles"
      subtitle="What each kind of user is allowed to do"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Administration' }, { label: 'Roles' }]}
      actions={
        canCreate ? (
          <Button size="xs" disabled={!catalogueReady} leftSection={<AppIcon name="plus" />} onClick={() => setDialog({ kind: 'create' })}>
            New role
          </Button>
        ) : undefined
      }
    >
      <PageState loading={loading} error={error} onRetry={refetch}>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {stats.map((s) => (
              <StatWidget key={s.label} {...s} />
            ))}
          </div>

          {/* row 2: table in a plain card */}
          <div className={`${CARD} p-4`}>
            <Text size="xs" c="dimmed" mb="sm">
              Admin is the built-in role and can always open everything. A role that users still have cannot be deleted.
            </Text>

            <CustomTable<Row>
              size="md"
              data={rows}
              columns={columns}
              searchInput
              searchPlaceholder="Search role"
              searchKeys={['name', 'description']}
              filters={{ created: 'date' }}
              defaultSort={{ accessor: 'name', direction: 'asc' }}
              noRecordText="No roles yet"
              onRowClick={(row) => openView(row.id)}
              exportCsv
              exportFileName="roles"
              print
              printTitle="Roles"
            />
          </div>
        </div>
      </PageState>

      {/* role drawer */}
      <Drawer opened={!!selected} onClose={closeView} position="right" size="lg" title={selected?.name ?? ''}>
        {selected && (
          <RoleDrawerBody
            row={selected}
            members={usersWith(selected.id)}
            canEdit={canEdit}
            canDelete={canDelete}
            onEdit={(r) => fromDrawer('edit', r)}
            onDelete={(r) => fromDrawer('delete', r)}
          />
        )}
      </Drawer>

      <RoleDialog
        opened={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        role={dialog?.kind === 'edit' ? (dialogRow ?? null) : null}
        existingNames={roles.map((r) => r.name)}
        catalogue={catalogue}
        nameLockedReason={dialog?.kind === 'edit' && dialogRow ? nameLockReason(dialogRow) : null}
        onClose={() => setDialog(null)}
        onSubmit={save}
      />

      <ContractConfirmDialog
        opened={dialog?.kind === 'delete' && !!dialogRow}
        title="Delete role"
        message={`Delete the role ${dialogRow?.name ?? ''}? This cannot be undone.`}
        confirmLabel="Delete role"
        onClose={() => setDialog(null)}
        onConfirm={remove}
      />
    </DashboardLayout>
  )
}

// #endregion
