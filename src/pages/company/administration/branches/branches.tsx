/**
 * ==========================================================================================
 *  BRANCHES PAGE: head office lists, adds, edits and deletes the company's branches
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link BranchesPage}: loads the branches ({@link useBranches}) and the plan ({@link useCurrentSubscription});
 *      Companies only: the menu hides this page for Individual accounts
 *   2. Clicking a row goes inside the branch (branchProfile.tsx)
 *   3. {@link TableTotals}: "Branches" shows how many are open out of what the plan allows
 *   4. A branch user sees only their own branch and may edit it; Add and Delete are for head office
 *   5. {@link addBlockedReason}: "Add branch" is off, with the reason, when the plan's limit is reached or the plan
 *      is still waiting for approval
 *   6. {@link BranchDialog}: adds or edits a branch (name, region, district); a new branch gets 3 roles
 *      (Admin, Manager, Accountant) to give to its users on the Users page
 *   7. Delete asks first in {@link ContractConfirmDialog}; it fails while users still hold the branch's roles
 *   8. Every result shows as a toast ({@link notifySuccess} / {@link notifyError})
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Button, Menu, Modal, Text, TextInput, Tooltip } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { PageState } from '../../../../components/pageState'
import { TableTotals, type TableTotal } from '../../../../components/tableTotals'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { ContractConfirmDialog } from '../../loans/contractDialogs'
import { notifyError, notifyInfo, notifySuccess } from '../../../../utils/notify'
import { useBranchMutations, useBranches, type Branch, type BranchBody } from '../../../../api/branches'
import { useCurrentSubscription, type Subscription } from '../../../../api/subscriptions'
import { usePageAccess } from '../../../auth/usePageAccess'

// #region Helpers

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'

/** An error's message, or a fallback. */
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

/** A date as "15 Dec 2026", or a dash. */
const day = (iso?: string | null) => (iso ? dayjs(iso).format('DD MMM YYYY') : '—')

/** Why a new branch cannot be added now, or null when it can. */
function addBlockedReason(plan: Subscription | undefined, count: number): string | null {
  if (!plan) return null
  if (plan.subscriptionStatus === 'PENDING') return 'Your plan is waiting for approval. You can add branches once it is approved.'
  const max = plan.branchesAccount
  if (max !== null && max !== undefined && count >= max) {
    return `Your plan allows ${max} ${max === 1 ? 'branch' : 'branches'}. Change your plan to add more.`
  }
  return null
}

// #endregion

// #region Branch dialog

/** What the dialog is doing: adding a branch, or editing one. */
export type BranchEdit = { mode: 'add' } | { mode: 'edit'; branch: Branch }

/** Adds or edits one branch; name and region are required, district is optional. */
export function BranchDialog({ edit, onClose }: { edit: BranchEdit | null; onClose: () => void }) {
  const { create, update } = useBranchMutations()
  const start = edit?.mode === 'edit' ? edit.branch : null
  const [name, setName] = useState(start?.branchName ?? '')
  const [region, setRegion] = useState(start?.region ?? '')
  const [district, setDistrict] = useState(start?.district ?? '')
  const [tried, setTried] = useState(false)
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error
  const ready = !!name.trim() && !!region.trim()

  /** Sends the branch, then a toast. */
  const save = async () => {
    setTried(true)
    if (!edit || !ready) return
    const body: BranchBody = { branchName: name.trim(), region: region.trim(), district: district.trim() || undefined }
    try {
      if (edit.mode === 'edit') {
        await update.mutateAsync({ id: edit.branch.branchId, body })
        notifySuccess(`${body.branchName} was updated.`, 'Branch saved')
      } else {
        await create.mutateAsync(body)
        notifySuccess(`${body.branchName} was added with its Admin, Manager and Accountant roles.`, 'Branch added')
      }
      onClose()
    } catch {
      // the error is shown in the dialog
    }
  }

  return (
    <Modal opened={!!edit} onClose={onClose} title={edit?.mode === 'edit' ? 'Edit branch' : 'Add branch'} centered>
      <div className="space-y-3">
        {edit?.mode === 'edit' && (
          <Text size="xs" c="dimmed">
            Branch ID {edit.branch.branchId} stays the same.
          </Text>
        )}
        <TextInput
          label="Branch name"
          withAsterisk
          placeholder="Dar es Salaam Branch"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          error={tried && !name.trim() ? 'Enter the branch name' : undefined}
          data-autofocus
        />
        <TextInput
          label="Region"
          withAsterisk
          placeholder="Dar es Salaam"
          value={region}
          onChange={(e) => setRegion(e.currentTarget.value)}
          error={tried && !region.trim() ? 'Enter the region' : undefined}
        />
        <TextInput label="District" placeholder="Ilala" value={district} onChange={(e) => setDistrict(e.currentTarget.value)} />
        {edit?.mode === 'add' && (
          <Text size="xs" c="dimmed">
            The branch gets its own Admin, Manager and Accountant roles. Give them to staff on the Users page.
          </Text>
        )}
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{messageOf(error, 'The branch could not be saved.')}</Text>
          </Alert>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button size="xs" variant="default" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="xs" loading={saving} onClick={() => void save()}>
            Save
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// #endregion

// #region Page

/** The Branches page (Administration). */
export function BranchesPage() {
  const navigate = useNavigate()
  /** Opens a branch from the inside. */
  const open = (b: Branch) => navigate(`/branches/${b.branchId}`)
  const { canEdit, canCreate, canDelete } = usePageAccess('administration', 'branches')
  const { data: branches = [], isLoading, error, refetch } = useBranches()
  const { data: plan } = useCurrentSubscription()
  const { remove } = useBranchMutations()
  const [edit, setEdit] = useState<BranchEdit | null>(null)
  const [toDelete, setToDelete] = useState<Branch | null>(null)

  const blocked = addBlockedReason(plan, branches.length)
  const max = plan?.branchesAccount
  const totals: TableTotal[] = [
    {
      label: 'Branches',
      value: max === null || max === undefined ? `${branches.length} (unlimited)` : `${branches.length} of ${max}`,
      tone: max !== null && max !== undefined && branches.length >= max ? 'pending' : undefined,
    },
  ]

  /** Deletes the branch, then a toast. */
  const confirmDelete = async () => {
    if (!toDelete) return
    const branch = toDelete
    setToDelete(null)
    try {
      await remove.mutateAsync(branch.branchId)
      notifyInfo(`${branch.branchName} and its roles were deleted.`, 'Branch deleted')
    } catch (e) {
      notifyError(messageOf(e, 'The branch could not be deleted.'))
    }
  }

  const columns: CustomTableColumn<Branch>[] = [
    { accessor: 'branchId', header: 'Branch ID' },
    { accessor: 'branchName', header: 'Name' },
    { accessor: 'region', header: 'Region', exportValue: (b) => b.region || '—', render: (b) => b.region || '—' },
    { accessor: 'district', header: 'District', exportValue: (b) => b.district || '—', render: (b) => b.district || '—' },
    { accessor: 'createdAt', header: 'Created', type: 'date', exportValue: (b) => day(b.createdAt), render: (b) => day(b.createdAt) },
  ]
  if (canEdit) {
    columns.push({
      accessor: 'updatedAt',
      header: 'Actions',
      sortable: false,
      align: 'right',
      exportValue: () => '',
      render: (b) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Menu position="bottom-end" shadow="md" width={180} withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Branch actions">
                <AppIcon name="ellipsis-vertical" />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<AppIcon name="pencil" />} onClick={() => setEdit({ mode: 'edit', branch: b })}>
                Edit
              </Menu.Item>
              {canDelete && (
                <Menu.Item color="red" leftSection={<AppIcon name="trash" />} onClick={() => setToDelete(b)}>
                  Delete
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        </div>
      ),
    })
  }

  return (
    <DashboardLayout
      title="Branches"
      subtitle="Your company's branches and where they are"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Administration' }, { label: 'Branches' }]}
      actions={
        canCreate ? (
          <Tooltip label={blocked} disabled={!blocked} withArrow multiline w={260}>
            <span>
              <Button size="xs" leftSection={<AppIcon name="plus" />} disabled={!!blocked} onClick={() => setEdit({ mode: 'add' })}>
                Add branch
              </Button>
            </span>
          </Tooltip>
        ) : undefined
      }
    >
      <PageState loading={isLoading} error={error ? messageOf(error, 'Could not load the branches.') : null} onRetry={() => void refetch()}>
        <div className={`${CARD} p-4`}>
          <div className="mb-3">
            <TableTotals items={totals} />
          </div>
          <CustomTable<Branch>
            size="md"
            idAccessor="branchId"
            data={branches}
            columns={columns}
            onRowClick={open}
            searchInput
            searchPlaceholder="Search name, ID or region"
            searchKeys={['branchName', 'branchId', 'region', 'district']}
            defaultSort={{ accessor: 'branchId', direction: 'asc' }}
            noRecordText="No branches yet"
            exportCsv
            exportFileName="branches"
            print
            printTitle="Branches"
          />
        </div>
      </PageState>

      {/* key: a fresh form each time the dialog opens */}
      <BranchDialog key={edit ? (edit.mode === 'edit' ? edit.branch.branchId : 'add') : 'closed'} edit={edit} onClose={() => setEdit(null)} />

      <ContractConfirmDialog
        opened={!!toDelete}
        title="Delete branch"
        message={`Delete ${toDelete?.branchName ?? 'this branch'}? Its Admin, Manager and Accountant roles are deleted too. This fails while any user still holds one of them.`}
        confirmLabel="Delete"
        onClose={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </DashboardLayout>
  )
}

// #endregion
