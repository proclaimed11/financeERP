/**
 * ==========================================================================================
 *  ROLES PAGE: the company's roles and what each may do, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RolesPage}: loads the roles with their permissions ({@link useRoleList}) and the users
 *      ({@link useCompanyUsers}) to count who has each role
 *   2. A table with the key figure above it (users without a role); clicking a row opens {@link RoleDrawerBody} (permissions and members)
 *      With branches, All / Head Branch / Branches tabs ({@link BranchTab}) and a Branch column and filter show where
 *      each role belongs; a new role made here belongs to head office
 *   3. New / Edit: {@link RoleDialog} saves the name, description and permissions ({@link useRoleMutations}); a
 *      branch user's New role is sent as a request to Head Branch instead
 *   4. {@link RoleRequests}: the branches' new-role requests waiting for approval ({@link useRoleRequests}), 10 per page; a Head
 *      Branch Admin approves (the role is created in that branch) or rejects them in {@link RequestDecisionDialog}
 *   5. Safety: Admin cannot be renamed or deleted; a role with users, or used by an approval level, cannot be
 *      deleted ({@link deleteBlockReason})
 *      A Head Branch user may make the new role in every branch at once (createInAllBranches): the toast says where it
 *      was created and which branches were skipped and why
 *   6. After each action a toast pops up at the top right ({@link notifySuccess} / {@link notifyError})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Badge, Button, Drawer, Menu, Modal, Pagination, Text, Textarea } from '@mantine/core'
import { useAuth } from '../../../../auth/authContext'
import { ADMIN_CODE } from './rolesContext'
import { notifyError, notifyInfo, notifySuccess } from '../../../../utils/notify'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { TableTotals, type TableTotal } from '../../../../components/tableTotals'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { CustomTabs } from '../../../../components/customTabs'
import { PageState } from '../../../../components/pageState'
import { ContractConfirmDialog } from '../../loans/contractDialogs'
import { roleRequestInfo, useRoleList, useRoleMutations, useRoleRequests } from '../../../../api/roles'
import type { ChangeRequest } from '../../../../api/platform'
import { HEAD_OFFICE } from '../../../../api/branches'
import { toCompanyUser, useCompanyUsers } from '../../../../api/users'
import { useMyCompany } from '../../../../api/companies'
import { usePageAccess } from '../../../auth/usePageAccess'
import type { CompanyUser } from '../users/usersData'
import { RoleDialog, type RoleInput } from './roleDialogs'
import { PERMISSION_GROUPS, REAL_ACTIONS, groupLabel, realActionLabel, type Role } from './rolesData'

// #region Page settings and rules

/** The white card around the table. */
const CARD = 'rounded-md bg-white shadow-card'

/** Which dialog is open, and for which role. */
type DialogState = { kind: 'create' } | { kind: 'edit' | 'delete'; id: string } | null

/** A role with its counts. usedBy: the approval chain steps that name this role (e.g. "Step 1 of the Account deactivation hierarchy"). */
type Row = Role & { userCount: number; permissionCount: number; areaCount: number; usedBy: string[] }

/** The table tabs when the company has branches. */
type BranchTab = 'all' | 'head' | 'branches'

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

/** Why the name cannot change: the built-in role, or an approval chain step keeps the role's name. */
function nameLockReason(r: Row): string | null {
  if (r.system) return `${r.name} is a built-in role, so its name stays fixed.`
  if (r.usedBy.length > 0) {
    return `${r.usedBy.join(', ')}. Change that hierarchy on the Approval Hierarchy page first.`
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
    { label: 'Approval steps', value: String(r.usedBy.length) },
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
        {r.branchId && <Field label="Branch" value={r.branch} />}
        <Field label="Approval steps" value={r.usedBy.length > 0 ? r.usedBy.join(', ') : 'None'} />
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

// #region Branch role requests

/** A decision being made on one request. */
export type Decision = { request: ChangeRequest; action: 'APPROVE' | 'REJECT' } | null

/** Confirms approving or rejecting a new-role request, with an optional reason. Reject has a red button. */
export function RequestDecisionDialog({ decision, branchOf, onClose }: { decision: Decision; branchOf: (id: string | null) => string; onClose: () => void }) {
  const { review } = useRoleRequests()
  const [reason, setReason] = useState('')
  const reject = decision?.action === 'REJECT'
  const info = decision ? roleRequestInfo(decision.request) : null

  /** Sends the decision, then a toast. */
  const send = () => {
    if (!decision || !info) return
    review.mutate(
      { id: decision.request.id, action: decision.action, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          if (reject) notifyInfo(`The request for ${info.roleName} was rejected.`, 'Request rejected')
          else notifySuccess(`${info.roleName} was created in ${branchOf(info.branchId)}.`, 'Role approved')
          setReason('')
          onClose()
        },
        onError: (err) => notifyError(err instanceof Error ? err.message : 'The decision could not be saved.'),
      },
    )
  }

  return (
    <Modal opened={!!decision} onClose={onClose} title={reject ? 'Reject role request' : 'Approve role request'} centered size="sm">
      <div className="space-y-3">
        <Text size="sm">
          {reject
            ? `Reject ${info?.roleName ?? 'this role'} for ${branchOf(info?.branchId ?? null)}? Nothing is created.`
            : `Approve ${info?.roleName ?? 'this role'} for ${branchOf(info?.branchId ?? null)}? The role is created in that branch; its permissions are then set by editing it.`}
        </Text>
        <Textarea
          label="Reason (optional)"
          placeholder={reject ? 'Why it is rejected' : 'A note for the branch'}
          autosize
          minRows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.currentTarget.value)}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button size="xs" variant="default" onClick={onClose} disabled={review.isPending}>
            Cancel
          </Button>
          <Button size="xs" color={reject ? 'red' : undefined} loading={review.isPending} onClick={send}>
            {reject ? 'Reject' : 'Approve'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/** How many role requests the Roles page card shows per page. */
const REQUESTS_PER_PAGE = 10

/** The new-role requests from branches as a list card (Roles page); only a Head Branch Admin gets Approve / Reject. */
export function RoleRequests({ canDecide, branchOf }: { canDecide: boolean; branchOf: (id: string | null) => string }) {
  const { pending } = useRoleRequests()
  const [decision, setDecision] = useState<Decision>(null)
  const [page, setPage] = useState(1)
  if (pending.length === 0) return null

  // 10 per page, so 100 requests never make the page endless
  const pages = Math.ceil(pending.length / REQUESTS_PER_PAGE)
  const current = Math.min(page, pages)
  const shown = pending.slice((current - 1) * REQUESTS_PER_PAGE, current * REQUESTS_PER_PAGE)

  return (
    <div className={`${CARD} p-4`}>
      <div className="mb-3 flex items-center gap-2">
        <AppIcon name="hourglass" size={15} className="text-amber-500" />
        <Text size="sm" fw={600}>
          New role requests from branches ({pending.length})
        </Text>
      </div>
      <ul className="divide-y divide-gray-100">
        {shown.map((r) => {
          const info = roleRequestInfo(r)
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5">
              <div className="min-w-0 flex-1 basis-60">
                <Text size="sm" fw={500} className="truncate">
                  {info.roleName} <span className="font-normal text-brand">· {branchOf(info.branchId)}</span>
                </Text>
                <Text size="xs" c="dimmed" className="truncate" title={info.description || undefined}>
                  {info.description ? `${info.description} · ` : ''}
                  Asked{r.requestedByName ? ` by ${r.requestedByName}` : ''}
                  {r.createdAt ? ` on ${dayjs(r.createdAt).format('DD MMM YYYY')}` : ''}
                </Text>
              </div>
              {canDecide ? (
                <div className="flex shrink-0 gap-2">
                  <Button size="xs" color="red" variant="light" onClick={() => setDecision({ request: r, action: 'REJECT' })}>
                    Reject
                  </Button>
                  <Button size="xs" onClick={() => setDecision({ request: r, action: 'APPROVE' })}>
                    Approve
                  </Button>
                </div>
              ) : (
                <Badge variant="light" color="yellow" radius="sm" size="sm" className="shrink-0">
                  Waiting for Head Branch
                </Badge>
              )}
            </li>
          )
        })}
      </ul>
      {pages > 1 && (
        <div className="mt-3 flex justify-end">
          <Pagination size="sm" total={pages} value={current} onChange={setPage} />
        </div>
      )}
      <RequestDecisionDialog key={decision?.request.id ?? 'none'} decision={decision} branchOf={branchOf} onClose={() => setDecision(null)} />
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
  const { create, createInAllBranches, update, remove: removeRole, catalogue, catalogueReady } = useRoleMutations()
  // the company's approval chain (Head Branch role names, in order): a role in it keeps its name and cannot be deleted
  const { data: company } = useMyCompany()
  const chain = company?.approvalHierarchy ?? []
  const stepsOf = (r: Role) =>
    r.branchId ? [] : chain.flatMap((name, i) => (name.trim() === r.name.trim() ? [`Step ${i + 1} of the Account deactivation hierarchy`] : []))

  const [dialog, setDialog] = useState<DialogState>(null)
  const [tab, setTab] = useState<BranchTab>('all')
  const { user } = useAuth()
  // a branch user's new role waits for Head Branch; only a Head Branch Admin decides on such requests
  const branchUser = !!user?.branchId
  const headAdmin = !branchUser && user?.roleCode === ADMIN_CODE
  const { canCreate, canEdit, canDelete } = usePageAccess('administration', 'roles')


  const users = useMemo(() => (usersQuery.data ?? []).map(toCompanyUser), [usersQuery.data])
  /** The users who have this role. */
  const usersWith = (roleId: string) => users.filter((u) => u.roleId === roleId)

  const rows: Row[] = roles.map((r) => ({
    ...r,
    userCount: usersWith(r.id).length,
    permissionCount: r.permissions.length,
    areaCount: grouped(r.permissions).length,
    usedBy: stepsOf(r),
  }))

  const withoutRole = users.filter((u) => !u.roleId).length

  // branches: tabs, a Branch column and a Branch filter (hidden for a company without branches)
  const hasBranches = rows.some((r) => !!r.branchId)
  const headRows = rows.filter((r) => !r.branchId)
  const branchRows = rows.filter((r) => !!r.branchId)
  const tabRows: Record<BranchTab, Row[]> = { all: rows, head: headRows, branches: branchRows }
  const branchOptions = [...new Set(rows.map((r) => r.branch))].map((b) => ({ value: b, label: b }))

  // the key figure inside the table card (it replaces the stat cards)
  const totals: TableTotal[] = [{ label: 'Users without a role', value: withoutRole, tone: 'bad' }]

  // /roles?role=<id> opens the drawer for that role
  const roleParam = params.get('role')
  const selected = roleParam ? (rows.find((r) => r.id === roleParam) ?? null) : null
  const openView = (id: string) => setParams({ role: id }, { replace: true })
  const closeView = () => setParams({}, { replace: true })

  const dialogRow = dialog && dialog.kind !== 'create' ? rows.find((r) => r.id === dialog.id) : undefined
  // role names only have to be unique inside one branch (each branch has its own Admin, Manager, Accountant)
  const nameScope = dialogRow?.branchId ?? user?.branchId ?? null
  /** A branch's name for its id, from the roles already loaded; Head Branch for none. */
  const branchOf = (id: string | null) => (!id ? HEAD_OFFICE : (rows.find((r) => r.branchId === id)?.branch ?? id))

  /** New role: create it with its permissions; Edit: save the name, description and permissions. */
  const save = async (input: RoleInput) => {
    try {
      if (dialog?.kind === 'create' && input.allBranches) {
        const result = await createInAllBranches.mutateAsync(input)
        const skipped = result.skipped.map((s) => `${s.branch} (${s.reason})`).join(', ')
        if (result.created.length > 0) {
          notifySuccess(`${input.name} was created in ${result.created.join(', ')}.`, 'Role created')
        }
        if (skipped) notifyInfo(`Skipped: ${skipped}.`, result.created.length > 0 ? 'Some branches skipped' : 'Not created')
      } else if (dialog?.kind === 'create') {
        const result = await create.mutateAsync(input)
        if (result === 'requested') {
          notifyInfo(`${input.name} was sent to Head Branch for approval.`, 'Request sent')
        } else {
          notifySuccess(`Role ${input.name} was created.`, 'Role created')
        }
      } else if (dialogRow) {
        await update.mutateAsync({
          ...input,
          id: dialogRow.id,
          system: dialogRow.system,
          code: dialogRow.code,
          // a locked name (built-in, or used by an approval level) is never changed
          name: nameLockReason(dialogRow) ? dialogRow.name : input.name,
        })
        notifySuccess(
          `Role ${dialogRow.name} was updated. People with this role see the change after they refresh the page.`,
          'Role updated',
        )
      }
      setDialog(null)
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not save the role.')
    }
  }

  /** Deletes the role in the open dialog. */
  const remove = async () => {
    if (!dialogRow || deleteBlockReason(dialogRow)) return
    try {
      await removeRole.mutateAsync(dialogRow.id)
      notifyInfo(`Role ${dialogRow.name} was deleted.`, 'Role deleted')
      if (selected?.id === dialogRow.id) closeView()
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not delete the role.')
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
    // one value per cell (tables.md): the name, type, counts and description each have their own column
    { accessor: 'name', header: 'Role', exportValue: (r) => r.name },
    ...(hasBranches ? [{ accessor: 'branch', header: 'Branch', exportValue: (r: Row) => r.branch } as CustomTableColumn<Row>] : []),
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
    { accessor: 'userCount', header: 'Users', exportValue: (r) => r.userCount },
    { accessor: 'permissionCount', header: 'Permissions', exportValue: (r) => r.permissionCount },
    { accessor: 'areaCount', header: 'Areas', exportValue: (r) => `${r.areaCount} of ${PERMISSION_GROUPS.length}` },
    { accessor: 'description', header: 'Description', exportValue: (r) => r.description || '—' },
    { accessor: 'created', header: 'Created', type: 'date' },
    {
      // the ⋮ menu holds every action; "id" is only used as the accessor
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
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
          <RoleRequests canDecide={headAdmin} branchOf={branchOf} />
          {/* the table in a plain card; the key figures sit at its top */}
          <div className={`${CARD} p-4`}>
            <Text size="xs" c="dimmed" mb="sm">
              Admin is the built-in role and can always open everything. A role that users still have cannot be deleted.
            </Text>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              {hasBranches && (
                <CustomTabs
                  ariaLabel="Role filters"
                  className="w-fit p-0"
                  value={tab}
                  onChange={(value) => setTab(value as BranchTab)}
                  tabs={[
                    { value: 'all', label: `All (${rows.length})` },
                    { value: 'head', label: `Head Branch (${headRows.length})` },
                    { value: 'branches', label: `Branches (${branchRows.length})` },
                  ]}
                />
              )}
              <TableTotals items={totals} />
            </div>

            <CustomTable<Row>
              size="md"
              data={hasBranches ? tabRows[tab] : rows}
              columns={columns}
              searchInput
              searchPlaceholder="Search role"
              searchKeys={['name', 'description']}
              filters={hasBranches ? { branch: branchOptions, created: 'date' } : { created: 'date' }}
              defaultSort={{ accessor: hasBranches ? 'branch' : 'name', direction: 'asc' }}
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
        existingNames={roles.filter((r) => r.branchId === nameScope).map((r) => r.name)}
        requestOnly={branchUser}
        canAllBranches={!branchUser}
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
