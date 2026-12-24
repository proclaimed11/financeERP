/**
 * ==========================================================================================
 *  REQUESTS: one page for every request: deciding them (Head Branch) or following them (branch users)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RequestsPage}: open to a Head Branch Admin / Manager, and to a branch user who has sent a request
 *      (rolesProvider.tsx). Reads the company's change requests (GET /companies/profile/change-requests)
 *   2. Deciders get two tabs:
 *      - {@link WaitingRequests}: every request waiting for this user, of any kind. Branches' new roles are approved /
 *        rejected here ({@link RequestDecisionDialog}, or many at once with {@link BulkDecisionDialog}); company
 *        requests are reviewed on Company Profile. A role asked twice in one branch is flagged Duplicate.
 *        Company Dashboard shows the same table capped to the latest few, with "View all" linking here
 *      - {@link RequestHistory}: every request, any status, with who decided and why
 *   3. A branch user gets {@link RequestHistory} of only the requests they sent ({@link sentBy}), to follow their status
 *   4. {@link requestStatus}: Waiting (and for which role), Approved or Rejected, as a coloured badge
 *      ({@link RequestStatusBadge}, also used on the branch Admin's Branch Dashboard)
 *   5. A company request waits for the role at its step of the company's approval chain ({@link isMyStep}), not for a
 *      role with the step's name: with the chain ["Admin"], step 1 belongs to the Admin
 *   6. Role changes and branch transfers (v5) carry their own steps. The server says whose turn it is
 *      ({@link useWaitingForMe}), so branch users who hold a step (e.g. the new branch acknowledging an arrival) see it
 *      too. They are approved / rejected here ({@link StepDecisionDialog}, with the step list); rejecting needs a reason
 *   7. {@link roleChangeText} says exactly what changes: "from role, branch → to role, branch", read from the request
 *      itself (payload); only an older request without it falls back to the steps and the users list
 *   8. Many at once ({@link BulkDecisionDialog}): tick branches' new roles (Head Admin) and role changes / transfers
 *      at your step, then Approve or Reject; one bulk call decides them all (reviewManyRequests). Rejecting needs a
 *      reason; any that could not be decided are listed with why
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Menu, Modal, Progress, Text, Textarea } from '@mantine/core'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../../../components/customTable/customTable'
import { LONG_TEXT_CLASS } from '../../../../components/customTable/longText'
import { AppIcon } from '../../../../components/appIcon'
import { CustomTabs } from '../../../../components/customTabs'
import { HEAD_OFFICE, useBranches } from '../../../../api/branches'
import { isRequestDecider, reviewManyRequests, roleRequestInfo, sentBy, useRoleRequests } from '../../../../api/roles'
import { useCompanyProfileMutations, useMyChangeRequests, useMyCompany, useWaitingForMe } from '../../../../api/companies'
import {
  ROLE_CHANGE_TYPES,
  isDeactivation,
  isMyStep,
  isStepBased,
  roleChangeInfo,
  type RoleSide,
  stageRole,
  waitingStep,
  type ChangeRequest,
} from '../../../../api/platform'
import { useCompanyRoles, useCompanyUsers } from '../../../../api/users'
import { useBranchScope } from '../../../../api/branchScope'
import { notifyError, notifyInfo, notifySuccess } from '../../../../utils/notify'
import { useAuth } from '../../../../auth/authContext'
import { ADMIN_CODE } from '../roles/rolesContext'
import { RequestDecisionDialog, type Decision } from '../roles/roles'

// #region Requests

/** What a company request is about, in words. */
const REQUEST_NAME: Record<string, string> = {
  ROLE_UPDATE: 'New role',
  PROFILE_UPDATE: 'Company details change',
  CERTIFICATE: 'New registration certificate',
  BUSINESS_TYPE: 'Business type change',
  APPROVAL_HIERARCHY: 'Approval chain change',
  USER_ROLE_CHANGE: 'Role change',
  USER_BRANCH_MOVE: 'Branch transfer',
}

/** True for a role change or branch transfer. */
const isRoleChange = (r: ChangeRequest) => ROLE_CHANGE_TYPES.includes(r.changeType ?? '')

/** What a role change needs to be described: role names by id, and each user's current branch. */
type ChangeWords = { roleName: (id: string | null) => string | null; placeOf: (userId: string | null) => string | null }

/** Reads the roles and users once, to name the new role and the user's branch. */
function useChangeWords(): ChangeWords {
  const { data: roles = [] } = useCompanyRoles()
  const { data: users = [] } = useCompanyUsers()
  return {
    roleName: (id) => roles.find((x) => x.id === id)?.roleName ?? null,
    placeOf: (userId) => {
      const u = users.find((x) => x.id === userId)
      return u ? (u.branchId ? (u.branchName ?? u.branchId) : HEAD_OFFICE) : null
    },
  }
}

/** Where a transfer goes: the receiving branch has the only branch steps (the branch being left just gets a notice). */
const transferTo = (r: ChangeRequest) => (r.steps ?? []).find((s) => !s.platform && s.branchName)?.branchName ?? HEAD_OFFICE

/** One side of a change in words: "Branch Accountant, Morogoro Branch" (no branch = Head Branch). */
const sideText = (s: RoleSide) => `${s.roleName ?? 'No role'}, ${s.branchName ?? HEAD_OFFICE}`

/**
 * In words: "Fatuma Shafii: Branch Accountant, Morogoro Branch → Branch Accountant, Tanga Branch", plus the reason.
 * An older request without from / to: "Asha Mrema → transfer to Morogoro (as Branch Accountant)".
 */
const roleChangeText = (r: ChangeRequest, words: ChangeWords) => {
  const info = roleChangeInfo(r)
  const why = info.reason ? ` (${info.reason})` : ''
  if (info.from && info.to) return `${info.userName}: ${sideText(info.from)} → ${sideText(info.to)}${why}`
  const role = words.roleName(info.roleId)
  if (r.changeType === 'USER_BRANCH_MOVE') return `${info.userName} → transfer to ${transferTo(r)}${role ? ` as ${role}` : ''}${why}`
  const place = words.placeOf(r.targetUserId ?? null)
  return `${info.userName} → new role: ${role ?? 'not named in the request'}${place ? ` (${place})` : ''}${why}`
}

/** The branch a request is about: where a transfer goes, or where the user works for a role change. */
const roleChangeBranch = (r: ChangeRequest, words: ChangeWords) => {
  const to = roleChangeInfo(r).to
  if (to) return to.branchName ?? HEAD_OFFICE
  return r.changeType === 'USER_BRANCH_MOVE' ? transferTo(r) : (words.placeOf(r.targetUserId ?? null) ?? HEAD_OFFICE)
}

/** A request's kind in words (older deletion requests read as deactivation). */
const requestKind = (r: ChangeRequest) =>
  isDeactivation(r.changeType) ? 'Account deactivation' : (REQUEST_NAME[r.changeType ?? ''] ?? 'Company change')

/** The flag shown when a role is asked for twice in one branch. */
const DUPLICATE = 'Duplicate'

/** One waiting request as a table row: any kind (new roles today, more kinds later). */
type RequestRow = {
  id: string
  kind: string
  /** the role asked for (role requests only) */
  roleName: string
  details: string
  branch: string
  /** "Duplicate" when the same role is asked for again in the same branch; empty otherwise */
  flag: string
  /** how many different branches asked for this same role name (role requests only) */
  branchesAsking: number
  requestedBy: string
  createdAt: string
  /** a branch's new role: decided right here; anything else is reviewed on Company Profile */
  isRole: boolean
  /** a role change or branch transfer: decided right here, step by step */
  isStep?: boolean
  request: ChangeRequest
}

/** Many requests being decided at once: which rows, approve or reject, and how to clear the selection after. */
type BulkDecision = {
  rows: RequestRow[]
  action: 'APPROVE' | 'REJECT'
  clear: () => void
} | null

/** Approves or rejects many requests in one go: one reason (needed to reject), a progress bar and a failure report. */
function BulkDecisionDialog({ bulk, onClose }: { bulk: BulkDecision; onClose: () => void }) {
  const { refreshAll } = useRoleRequests()
  const [reason, setReason] = useState('')
  const [finished, setFinished] = useState<number | null>(null)
  const [failed, setFailed] = useState<{ name: string; message: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const reject = bulk?.action === 'REJECT'
  const roles = bulk?.rows.filter((r) => r.isRole).length ?? 0
  const changes = bulk?.rows.filter((r) => r.isStep).length ?? 0
  const count = bulk?.rows.length ?? 0
  const running = finished !== null && finished < count
  const word = (n: number) => `${n} ${n === 1 ? 'request' : 'requests'}`

  /** Sends every decision one after another, then refreshes once and reports. */
  const run = async () => {
    if (!bulk) return
    if (reject && !reason.trim()) {
      setError('Give a reason to reject')
      return
    }
    setFinished(0)
    const result = await reviewManyRequests(
      bulk.rows.map((r) => r.id),
      bulk.action,
      reason.trim() || undefined,
      setFinished,
    )
    refreshAll()
    bulk.clear()
    const nameOf = (id: string) => {
      const r = bulk.rows.find((x) => x.id === id)
      return r ? (r.isStep ? r.details : r.roleName) : 'A request'
    }
    if (result.done.length > 0) {
      notifySuccess(
        `${word(result.done.length)} ${reject ? 'rejected' : 'approved'}.`,
        reject ? 'Requests rejected' : 'Requests approved',
      )
    }
    if (result.failed.length === 0) onClose()
    else setFailed(result.failed.map((f) => ({ name: nameOf(f.id), message: f.message })))
  }

  return (
    <Modal
      opened={!!bulk}
      onClose={running ? () => undefined : onClose}
      withCloseButton={!running}
      title={reject ? `Reject ${word(count)}` : `Approve ${word(count)}`}
      centered
      size="md"
    >
      {failed.length > 0 ? (
        <div className="space-y-3">
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">
              {word(failed.length)} could not be {reject ? 'rejected' : 'approved'}. The rest were done.
            </Text>
          </Alert>
          <ul className="max-h-60 space-y-1 overflow-y-auto">
            {failed.map((f, i) => (
              <li key={i} className="text-sm">
                <b>{f.name}</b>: <span className="text-slate-600">{f.message}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end">
            <Button size="xs" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Text size="sm">
            {reject
              ? `Reject ${word(count)}? Nothing changes for them; whoever asked is told.`
              : `Approve ${word(count)}?`}
          </Text>
          {!reject && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-gray-600">
              {roles > 0 && <li>{roles} new {roles === 1 ? 'role is' : 'roles are'} created in {roles === 1 ? 'its branch' : 'their branches'}.</li>}
              {changes > 0 && (
                <li>
                  {changes} role {changes === 1 ? 'change moves' : 'changes move'} to the next step; a change applies after
                  its last step.
                </li>
              )}
            </ul>
          )}
          <Textarea
            label={reject ? 'Reason (used for every request)' : 'Note (optional, used for every request)'}
            withAsterisk={reject}
            error={error}
            placeholder={reject ? 'Why they are rejected' : 'A note for the branches'}
            autosize
            minRows={2}
            maxLength={500}
            value={reason}
            disabled={finished !== null}
            onChange={(e) => {
              setReason(e.currentTarget.value)
              setError(null)
            }}
          />
          {finished !== null && (
            <div>
              <Progress value={(finished / Math.max(count, 1)) * 100} size="sm" animated={running} />
              <Text size="xs" c="dimmed" mt={4}>
                {reject ? 'Rejecting' : 'Approving'} {finished} of {count}…
              </Text>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button size="xs" variant="default" onClick={onClose} disabled={finished !== null}>
              Cancel
            </Button>
            <Button size="xs" color={reject ? 'red' : undefined} loading={running} onClick={() => void run()}>
              {reject ? `Reject ${count}` : `Approve ${count}`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

/**
 * Every request waiting for this user, in one table: branches' new roles (a Head Branch Admin approves or rejects
 * them here, one by one or many ticked at once) and company requests at this user's approval step (reviewed on
 * Company Profile). Paged, searchable, filterable by kind, branch and flag, so 100 requests stay tidy.
 */
export function WaitingRequests({
  branchOf,
  limit,
  tabs,
}: {
  branchOf: (id: string | null) => string
  limit?: number
  /** the page's tab row, shown at the top of the card (Requests page) */
  tabs?: ReactNode
}) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { pending: roleRequests, loading } = useRoleRequests()
  const { data: all = [] } = useMyChangeRequests()
  const [decision, setDecision] = useState<Decision>(null)
  const [bulk, setBulk] = useState<BulkDecision>(null)
  // only a Head Branch Admin decides on new roles from branches
  const headAdmin = !user?.branchId && user?.roleCode === ADMIN_CODE
  // company requests (e.g. account deactivation) waiting at this user's step: MANAGER or ADMIN
  const { data: company } = useMyCompany()
  const { data: waitingIds } = useWaitingForMe()
  const words = useChangeWords()
  // a request with its own steps waits for whoever the server says; older ones by the company's chain
  const myTurn = (r: ChangeRequest) =>
    isStepBased(r) ? !!waitingIds?.has(r.id) : isMyStep(r, company?.approvalHierarchy, user)
  const internal = all.filter(
    (r) => r.status === 'PENDING' && r.changeType !== 'ROLE_UPDATE' && !isRoleChange(r) && myTurn(r),
  )
  const stepChanges = all.filter((r) => r.status === 'PENDING' && isRoleChange(r) && myTurn(r))
  const [stepDecision, setStepDecision] = useState<Decision>(null)

  // the same role asked for twice in one branch is a duplicate; the same role from many branches gets a count
  const asked = roleRequests.map((r) => ({ r, info: roleRequestInfo(r) }))
  const nameKey = (name: string) => name.trim().toLowerCase()
  const perBranch = new Map<string, number>()
  const branchesPerName = new Map<string, Set<string>>()
  for (const { info } of asked) {
    const key = `${info.branchId ?? ''}|${nameKey(info.roleName)}`
    perBranch.set(key, (perBranch.get(key) ?? 0) + 1)
    branchesPerName.set(
      nameKey(info.roleName),
      (branchesPerName.get(nameKey(info.roleName)) ?? new Set()).add(info.branchId ?? ''),
    )
  }

  const rows: RequestRow[] = [
    ...asked.map(({ r, info }) => ({
      id: r.id,
      kind: requestKind(r),
      roleName: info.roleName,
      details: info.description ? `${info.roleName}: ${info.description}` : info.roleName,
      branch: branchOf(info.branchId),
      flag: (perBranch.get(`${info.branchId ?? ''}|${nameKey(info.roleName)}`) ?? 0) > 1 ? DUPLICATE : '',
      branchesAsking: branchesPerName.get(nameKey(info.roleName))?.size ?? 1,
      requestedBy: r.requestedByName ?? '',
      createdAt: r.createdAt ? r.createdAt.slice(0, 10) : '',
      isRole: true,
      request: r,
    })),
    ...stepChanges.map((r) => ({
      id: r.id,
      kind: requestKind(r),
      roleName: requestKind(r),
      details: roleChangeText(r, words),
      branch: roleChangeBranch(r, words),
      flag: '',
      branchesAsking: 0,
      requestedBy: r.requestedByName ?? '',
      createdAt: r.createdAt ? r.createdAt.slice(0, 10) : '',
      isRole: false,
      isStep: true,
      request: r,
    })),
    ...internal.map((r) => ({
      id: r.id,
      kind: requestKind(r),
      roleName: requestKind(r),
      details: isDeactivation(r.changeType) ? 'Switch the company account off' : 'Change to the company',
      branch: HEAD_OFFICE,
      flag: '',
      branchesAsking: 0,
      requestedBy: r.requestedByName ?? '',
      createdAt: r.createdAt ? r.createdAt.slice(0, 10) : '',
      isRole: false,
      request: r,
    })),
  ]

  const options = (values: string[]) => [...new Set(values.filter(Boolean))].map((v) => ({ value: v, label: v }))
  /** A row that can be decided in bulk: a branch's new role (Head Admin) or a role change / transfer at my step. */
  const canTick = (r: RequestRow) => (r.isRole && headAdmin) || !!r.isStep
  // a preview (Company Dashboard) shows only the newest few, with fewer columns and no search, filters or ticks
  const preview = limit !== undefined
  const shown = preview ? [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit) : rows
  const duplicates = rows.filter((r) => r.flag === DUPLICATE).length

  const columns: CustomTableColumn<RequestRow>[] = [
    {
      accessor: 'kind',
      header: 'Request',
      render: (r) => (
        <Badge
          variant="light"
          radius="sm"
          size="sm"
          color={isDeactivation(r.request.changeType) ? 'red' : r.isRole ? 'blue' : r.isStep ? 'violet' : 'gray'}
        >
          {r.kind}
        </Badge>
      ),
      exportValue: (r) => r.kind,
    },
    {
      accessor: 'details',
      header: 'Details',
      // long text wraps to a new line after about 12 words
      render: (r) => (
        <span className={LONG_TEXT_CLASS}>
          {r.details}
        </span>
      ),
    },
    {
      accessor: 'branch',
      header: 'Branch',
      render: (r) => <span className="text-brand">{r.branch}</span>,
      exportValue: (r) => r.branch,
    },
    {
      accessor: 'flag',
      header: 'Flag',
      // Duplicate: asked again in the same branch. "Asked by N branches": maybe make it a standard role everywhere
      render: (r) =>
        r.flag ? (
          <Badge variant="light" color="orange" radius="sm" size="sm">
            {r.flag}
          </Badge>
        ) : r.branchesAsking > 1 ? (
          <Text size="xs" c="dimmed" className="whitespace-nowrap">
            Asked by {r.branchesAsking} branches
          </Text>
        ) : (
          <span className="text-gray-300">—</span>
        ),
      exportValue: (r) => r.flag || (r.branchesAsking > 1 ? `Asked by ${r.branchesAsking} branches` : ''),
    },
    {
      accessor: 'requestedBy',
      header: 'Asked by',
      render: (r) => r.requestedBy || '—',
      exportValue: (r) => r.requestedBy || '—',
    },
    { accessor: 'createdAt', header: 'Asked on', type: 'date' },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      exportValue: () => '',
      render: (r) =>
        r.isRole && !headAdmin ? (
          <Badge variant="light" color="yellow" radius="sm" size="sm">
            Waiting for Head Branch
          </Badge>
        ) : (
          <div onClick={(e) => e.stopPropagation()}>
            <Menu position="bottom-end" shadow="md" width={200} withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" size="sm" aria-label={`Actions for ${r.kind}`}>
                  <AppIcon name="ellipsis-vertical" />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                {r.isStep ? (
                  <>
                    <Menu.Item
                      leftSection={<AppIcon name="check" />}
                      onClick={() => setStepDecision({ request: r.request, action: 'APPROVE' })}
                    >
                      Approve
                    </Menu.Item>
                    <Menu.Item
                      color="red"
                      leftSection={<AppIcon name="x" />}
                      onClick={() => setStepDecision({ request: r.request, action: 'REJECT' })}
                    >
                      Reject
                    </Menu.Item>
                  </>
                ) : r.isRole ? (
                  <>
                    <Menu.Item
                      leftSection={<AppIcon name="check" />}
                      onClick={() => setDecision({ request: r.request, action: 'APPROVE' })}
                    >
                      Approve
                    </Menu.Item>
                    <Menu.Item
                      color="red"
                      leftSection={<AppIcon name="x" />}
                      onClick={() => setDecision({ request: r.request, action: 'REJECT' })}
                    >
                      Reject
                    </Menu.Item>
                  </>
                ) : (
                  <Menu.Item leftSection={<AppIcon name="eye" />} onClick={() => navigate('/company-profile')}>
                    Review on Company Profile
                  </Menu.Item>
                )}
              </Menu.Dropdown>
            </Menu>
          </div>
        ),
    },
  ]

  return (
    <div className="rounded-md bg-white p-4 shadow-card">
      {tabs && <div className="mb-3">{tabs}</div>}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <AppIcon name="hourglass" size={15} className="text-amber-500" />
          <Text size="sm" fw={600}>
            Requests waiting for you{loading ? '' : ` (${rows.length})`}
          </Text>
        </div>
        {!preview && rows.some(canTick) && (
          <Text size="xs" c="dimmed">
            Tick requests to approve or reject many at once.
            {duplicates > 0 ? ` ${duplicates} look like duplicates: filter by Flag to find them.` : ''}
          </Text>
        )}
        {preview && rows.length > 0 && (
          <Button size="compact-xs" variant="subtle" ml="auto" onClick={() => navigate('/requests')}>
            View all{rows.length > (limit ?? 0) ? ` (${rows.length})` : ''}
          </Button>
        )}
      </div>
      {preview ? (
        <CustomTable<RequestRow>
          size="md"
          data={shown}
          columns={columns.filter((c) => ['kind', 'details', 'branch', 'id'].includes(String(c.accessor)))}
          loading={loading}
          noRecordText="No requests are waiting for you"
        />
      ) : (
        <CustomTable<RequestRow>
          size="md"
          data={rows}
          columns={columns}
          loading={loading}
          searchInput
          searchPlaceholder="Search request, details or who asked"
          searchKeys={['kind', 'details', 'requestedBy']}
          filters={{
            kind: options(rows.map((r) => r.kind)),
            branch: options(rows.map((r) => r.branch)),
            flag: options(rows.map((r) => r.flag)),
            createdAt: 'date',
          }}
          defaultSort={{ accessor: 'createdAt', direction: 'desc' }}
          noRecordText="No requests are waiting for you"
          pagination
          pageSize={10}
          selectCheckbox={rows.some(canTick)}
          isRowSelectable={canTick}
          selectionActions={(selected, clear) => {
            const roleRows = selected.filter(canTick)
            return (
              <>
                <Button
                  size="compact-xs"
                  color="red"
                  variant="light"
                  onClick={() => setBulk({ rows: roleRows, action: 'REJECT', clear })}
                >
                  Reject ({roleRows.length})
                </Button>
                <Button size="compact-xs" onClick={() => setBulk({ rows: roleRows, action: 'APPROVE', clear })}>
                  Approve ({roleRows.length})
                </Button>
              </>
            )
          }}
          exportCsv
          exportFileName="requests"
        />
      )}
      <RequestDecisionDialog
        key={decision?.request.id ?? 'decision-none'}
        decision={decision}
        branchOf={branchOf}
        onClose={() => setDecision(null)}
      />
      <StepDecisionDialog
        key={stepDecision ? `${stepDecision.request.id}-${stepDecision.action}` : 'step-none'}
        decision={stepDecision}
        text={stepDecision ? roleChangeText(stepDecision.request, words) : ''}
        onClose={() => setStepDecision(null)}
      />
      {/* key: a fresh dialog (no old progress) for every bulk decision */}
      <BulkDecisionDialog
        key={bulk ? `${bulk.action}-${bulk.rows.length}-${bulk.rows[0]?.id}` : 'bulk-none'}
        bulk={bulk}
        onClose={() => setBulk(null)}
      />
    </div>
  )
}

/** The server's reason a step was skipped, written out in plain words (no "rule 1b" codes). */
function skipText(reason: string) {
  if (/requester/i.test(reason)) return 'the person who asked for this change does not approve it, so someone else does'
  if (/nobody|no one|no holder|not held/i.test(reason)) return 'nobody holds this role here'
  if (/target|subject|person being|the user/i.test(reason))
    return 'the person being changed never approves their own change'
  return reason.replace(/\s*\(rule[^)]*\)/gi, '').trim()
}

/** The steps of a role change, in order: approved, deciding now, later, skipped (each with its own icon). */
function StepList({ request }: { request: ChangeRequest }) {
  const mark: Record<string, { icon: string; color: string; word: string }> = {
    APPROVED: { icon: 'circle-check', color: 'text-green-600', word: 'Approved' },
    REJECTED: { icon: 'circle-x', color: 'text-red-600', word: 'Rejected' },
    WAITING: { icon: 'hourglass', color: 'text-amber-500', word: 'Deciding now' },
    PENDING: { icon: 'chevron-right', color: 'text-gray-400', word: 'Later' },
    SKIPPED: { icon: 'minus', color: 'text-gray-400', word: 'Skipped' },
  }
  return (
    <ol className="space-y-1.5 rounded-md border border-gray-100 bg-gray-50 p-3">
      {(request.steps ?? []).map((s, i) => {
        const m = mark[s.status ?? ''] ?? mark.PENDING
        return (
          <li key={s.stepNo ?? i} className="flex items-start gap-2 text-sm">
            <AppIcon name={m.icon} size={15} className={`mt-0.5 shrink-0 ${m.color}`} />
            <span className="min-w-0">
              <span className="font-medium text-gray-800">
                {s.platform ? 'Platform admin' : (s.label ?? `Step ${s.stepNo ?? i + 1}`)}
                {s.branchName ? ` · ${s.branchName}` : ''}
              </span>
              <span className="block text-xs text-gray-500">
                {m.word}
                {s.reviewerName ? ` by ${s.reviewerName}` : ''}
                {s.skipReason ? `: ${skipText(s.skipReason)}` : ''}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Approves or rejects one step of a role change or transfer; rejecting needs a reason (red button). */
function StepDecisionDialog({ decision, text, onClose }: { decision: Decision; text: string; onClose: () => void }) {
  const { review } = useCompanyProfileMutations()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const reject = decision?.action === 'REJECT'
  const kind = decision ? requestKind(decision.request) : ''

  /** Sends the decision, then a toast. */
  const send = () => {
    if (!decision) return
    if (reject && reason.trim().length === 0) {
      setError('Give a reason to reject')
      return
    }
    review.mutate(
      { id: decision.request.id, action: decision.action, reason: reason.trim() || undefined },
      {
        onSuccess: (next) => {
          if (reject) notifyInfo(`The ${kind.toLowerCase()} was rejected: ${text}.`, 'Request rejected')
          else if (next.status === 'APPROVED') notifySuccess(`Done: ${text}.`, `${kind} approved`)
          else notifySuccess(`Your step is approved. It now waits for ${stageRole(next) ?? 'the next step'}.`, 'Step approved')
          onClose()
        },
        onError: (err) => notifyError(err instanceof Error ? err.message : 'The decision could not be saved.'),
      },
    )
  }

  return (
    <Modal opened={!!decision} onClose={onClose} title={`${reject ? 'Reject' : 'Approve'} ${kind.toLowerCase()}`} centered size="md">
      <div className="space-y-3">
        <Text size="sm">
          {reject ? 'Reject ' : 'Approve '}
          <b>{text}</b>?{' '}
          {reject ? 'Nothing changes; the requester and the user are told.' : 'The change applies after the last step.'}
        </Text>
        {decision && <StepList request={decision.request} />}
        <Textarea
          label={reject ? 'Reason' : 'Note (optional)'}
          withAsterisk={reject}
          placeholder={reject ? 'Why it is rejected' : 'e.g. Welcome to Arusha'}
          autosize
          minRows={2}
          maxLength={500}
          value={reason}
          error={error}
          onChange={(e) => {
            setReason(e.currentTarget.value)
            setError(null)
          }}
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

// #endregion

// #region History

/** A request's status in words and colour; a waiting one also says at which step. */
function requestStatus(r: ChangeRequest, chain?: string[] | null): { label: string; color: string } {
  if (r.status === 'APPROVED') return { label: 'Approved', color: 'green' }
  if (r.status === 'REJECTED') return { label: 'Rejected', color: 'red' }
  if (isStepBased(r)) {
    const step = waitingStep(r)
    return { label: step ? `Waiting: ${step.platform ? 'Platform' : (step.label ?? 'next step')}` : 'Waiting', color: 'yellow' }
  }
  if (!r.approvalStage) return { label: 'Waiting', color: 'yellow' }
  const role = stageRole(r, chain)
  const at = !role ? 'Platform' : r.changeType === 'ROLE_UPDATE' ? 'Head Branch' : role
  return { label: `Waiting: ${at}`, color: 'yellow' }
}

/** A request's status as a coloured badge (also used on the branch Admin's Branch Dashboard). */
export function RequestStatusBadge({ request }: { request: ChangeRequest }) {
  const { data: company } = useMyCompany()
  const s = requestStatus(request, company?.approvalHierarchy)
  return (
    <Badge variant="light" radius="sm" size="sm" color={s.color}>
      {s.label}
    </Badge>
  )
}

/** One request of any status as a table row. */
type HistoryRow = {
  id: string
  kind: string
  details: string
  branch: string
  requestedBy: string
  createdAt: string
  status: string
  statusColor: string
  decidedBy: string
  reason: string
}

/** A short description of what a request asks for. */
const detailsOf = (r: ChangeRequest, words: ChangeWords) => {
  if (isRoleChange(r)) return roleChangeText(r, words)
  if (r.changeType === 'ROLE_UPDATE') {
    const info = roleRequestInfo(r)
    return info.description ? `${info.roleName}: ${info.description}` : info.roleName
  }
  return isDeactivation(r.changeType) ? 'Switch the company account off' : 'Change to the company'
}

/** The table of requests with their status: everything (deciders) or only one's own (branch users). */
function RequestHistory({
  requests,
  loading,
  branchOf,
  own,
  tabs,
}: {
  requests: ChangeRequest[]
  loading: boolean
  branchOf: (id: string | null) => string
  /** true: only the user's own requests, so no "Asked by" column */
  own: boolean
  /** the page's tab row, shown at the top of the card */
  tabs?: ReactNode
}) {
  const { data: company } = useMyCompany()
  const words = useChangeWords()
  const rows: HistoryRow[] = requests.map((r) => {
    const s = requestStatus(r, company?.approvalHierarchy)
    return {
      id: r.id,
      kind: requestKind(r),
      details: detailsOf(r, words),
      branch: isRoleChange(r)
        ? roleChangeBranch(r, words)
        : r.changeType === 'ROLE_UPDATE'
          ? branchOf(roleRequestInfo(r).branchId)
          : HEAD_OFFICE,
      requestedBy: r.requestedByName ?? '',
      createdAt: r.createdAt ? r.createdAt.slice(0, 10) : '',
      status: s.label,
      statusColor: s.color,
      decidedBy: r.reviewedByName ?? '',
      reason: r.rejectionReason ?? '',
    }
  })
  const options = (values: string[]) => [...new Set(values.filter(Boolean))].map((v) => ({ value: v, label: v }))

  const columns: CustomTableColumn<HistoryRow>[] = [
    {
      accessor: 'kind',
      header: 'Request',
      render: (r) => (
        <Badge variant="light" radius="sm" size="sm" color="gray">
          {r.kind}
        </Badge>
      ),
      exportValue: (r) => r.kind,
    },
    {
      accessor: 'details',
      header: 'Details',
      render: (r) => (
        <span className={LONG_TEXT_CLASS}>
          {r.details}
        </span>
      ),
    },
    {
      accessor: 'branch',
      header: 'Branch',
      render: (r) => <span className="text-brand">{r.branch}</span>,
      exportValue: (r) => r.branch,
    },
    ...(own
      ? []
      : [
          {
            accessor: 'requestedBy',
            header: 'Asked by',
            render: (r: HistoryRow) => r.requestedBy || '—',
            exportValue: (r: HistoryRow) => r.requestedBy || '—',
          } as CustomTableColumn<HistoryRow>,
        ]),
    { accessor: 'createdAt', header: 'Asked on', type: 'date' },
    {
      accessor: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant="light" radius="sm" size="sm" color={r.statusColor}>
          {r.status}
        </Badge>
      ),
      exportValue: (r) => r.status,
    },
    {
      accessor: 'decidedBy',
      header: 'Decided by',
      render: (r) => r.decidedBy || '—',
      exportValue: (r) => r.decidedBy || '—',
    },
    {
      accessor: 'reason',
      header: 'Reason',
      sortable: false,
      render: (r) =>
        r.reason ? (
          <span className={LONG_TEXT_CLASS}>
            {r.reason}
          </span>
        ) : (
          <span className="text-gray-300">—</span>
        ),
      exportValue: (r) => r.reason,
    },
  ]

  return (
    <div className="rounded-md bg-white p-4 shadow-card">
      {tabs && <div className="mb-3">{tabs}</div>}
      <CustomTable<HistoryRow>
        size="md"
        data={rows}
        columns={columns}
        loading={loading}
        searchInput
        searchPlaceholder={own ? 'Search request or details' : 'Search request, details or who asked'}
        searchKeys={['kind', 'details', 'requestedBy']}
        filters={{
          kind: options(rows.map((r) => r.kind)),
          status: options(rows.map((r) => r.status)),
          branch: options(rows.map((r) => r.branch)),
          createdAt: 'date',
        }}
        defaultSort={{ accessor: 'createdAt', direction: 'desc' }}
        noRecordText={own ? 'You have not sent any request yet' : 'No requests yet'}
        pagination
        pageSize={10}
        exportCsv
        exportFileName={own ? 'my requests' : 'requests'}
      />
    </div>
  )
}

// #endregion

// #region Page

/** The Requests page: decide (Head Branch Admin / Manager) or follow your own (branch users). */
export function RequestsPage() {
  const { user } = useAuth()
  const scope = useBranchScope()
  const branchUser = !!user?.branchId || !!scope
  const { data: waitingIds } = useWaitingForMe()
  // Head Branch Admin / Manager, or anyone who holds a waiting step (e.g. a branch acknowledging an arrival)
  const decider = isRequestDecider(user?.roleCode, branchUser) || (waitingIds?.size ?? 0) > 0
  const { data: all = [], isLoading } = useMyChangeRequests()
  const { data: branches = [] } = useBranches(decider)
  const [tab, setTab] = useState('waiting')

  const branchOf = (id: string | null) =>
    !id
      ? HEAD_OFFICE
      : (branches.find((b) => b.branchId === id)?.branchName ?? (id === user?.branchId ? (user?.branchName ?? id) : id))
  // the same requests the Waiting table lists: branches' new roles, and company requests at this user's step
  const { data: company } = useMyCompany()
  const waiting = all.filter(
    (r) =>
      r.status === 'PENDING' &&
      (isStepBased(r)
        ? !!waitingIds?.has(r.id)
        : r.changeType === 'ROLE_UPDATE' || isMyStep(r, company?.approvalHierarchy, user)),
  ).length
  const mine = useMemo(() => (user ? all.filter((r) => sentBy(r, user)) : []), [all, user])

  /** the tab row, shown at the top of the table card like every other page */
  const tabRow = (
    <CustomTabs
      ariaLabel="Request views"
      className="w-fit p-0"
      value={tab}
      onChange={setTab}
      tabs={[
        {
          value: 'waiting',
          label: 'Waiting for me',
          count: isLoading ? undefined : waiting,
        },
        {
          value: 'all',
          label: 'All requests',
          count: isLoading ? undefined : all.length,
        },
      ]}
    />
  )

  return (
    <DashboardLayout
      title="Requests"
      subtitle={
        decider ? 'Decide what is waiting for you, and look back at every request' : 'The requests you sent and where they stand'
      }
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Requests' }]}
    >
      {decider ? (
        tab === 'waiting' ? (
          <WaitingRequests branchOf={branchOf} tabs={tabRow} />
        ) : (
          <RequestHistory requests={all} loading={isLoading} branchOf={branchOf} own={false} tabs={tabRow} />
        )
      ) : (
        <RequestHistory requests={mine} loading={isLoading} branchOf={branchOf} own />
      )}
    </DashboardLayout>
  )
}

// #endregion
