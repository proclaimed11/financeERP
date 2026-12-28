/**
 * ==========================================================================================
 *  PLATFORM CHANGE REQUESTS: the companies' changes that wait for the platform admin to approve or reject
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformChangeRequestsPage}: loads every request ({@link usePlatformChangeRequests}) and splits them
 *      into {@link TABS} (Waiting for you, With the company, Approved, Rejected, All)
 *   2. The table lists them; a row (or "View details") opens {@link RequestDrawerBody}: who asked, when, and
 *      {@link ProposedChange}: what would change (current value -> new value)
 *   3. Approve / Reject open {@link ReviewDialog} (optional reason); it sends the decision
 *      ({@link useReviewChangeRequest}). On approval the server applies the change and emails the company
 *   4. {@link NewCertificateRow}: for a new certificate (or a switch to Company) the attached file can be viewed
 *      before deciding ({@link useChangeRequestCertificate})
 *   5. {@link ApprovalHistory}: who asked, each step's decision and comment, and who it waits for now (also used on
 *      the company's Company Profile), read from the request's "reviews" list
 *   6. Only requests at the platform stage can be decided ({@link canDecide}); account deactivation goes through
 *      the company's own approval steps first
 *   7. {@link stageRole}: names the role of each company step from the company's approval chain
 *   8. A chain change for one action shows the action and its levels in order ({@link levelWords}, e.g. "Head Manager →
 *      Platform admin"); an older company-wide chain change shows the chain now and after approval
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Drawer, Group, Menu, Modal, Skeleton, Text, Textarea, Timeline } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTabs } from '../../components/customTabs'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { notifyInfo, notifySuccess } from '../../utils/notify'
import {
  usePlatformChangeRequests,
  usePlatformCompany,
  useChangeRequestCertificate,
  useReviewChangeRequest,
  isDeactivation,
  stageRole,
  type ChangeRequest,
} from '../../api/platform'
import { BUSINESS_TYPE_LABEL, formatDate, labelOf } from './platformData'
import { CompanyFileRow } from './platformCompanyDetail'
import { DocumentViewer } from '../../components/documentViewer'

// #region Labels

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'
/** The longest reason the server accepts. */
const REASON_MAX = 500

/** Each kind of change: its name, badge colour and icon. */
const TYPE: Record<string, { label: string; color: string; icon: string }> = {
  PROFILE_UPDATE: { label: 'Company details', color: 'blue', icon: 'building-2' },
  CERTIFICATE: { label: 'New certificate', color: 'violet', icon: 'file-check' },
  BUSINESS_TYPE: { label: 'Business type', color: 'cyan', icon: 'arrow-left-right' },
  ACCOUNT_DEACTIVATION: { label: 'Deactivate account', color: 'red', icon: 'lock-keyhole' },
  ACCOUNT_DELETION: { label: 'Deactivate account', color: 'red', icon: 'lock-keyhole' },
  ROLE_UPDATE: { label: 'Role change', color: 'gray', icon: 'key-round' },
  APPROVAL_HIERARCHY: { label: 'Approval chain', color: 'gray', icon: 'network' },
}
/** The look of a change type, also for a type this page does not know yet. */
const typeOf = (t?: string | null) => TYPE[t ?? ''] ?? { label: t ?? 'Change', color: 'gray', icon: 'file-text' }

/** The request's state. */
const STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'yellow' },
  APPROVED: { label: 'Approved', color: 'green' },
  REJECTED: { label: 'Rejected', color: 'red' },
}

/** Who a pending request is waiting for. */
const STAGE: Record<string, string> = {
  MANAGER: 'Company · step 1',
  ADMIN: 'Company · step 2',
  PLATFORM: 'You',
}

/** The company details fields a details edit may carry, in the order they are shown. */
const FIELD_LABEL: Record<string, string> = {
  companyBusinessName: 'Business name',
  companyPhoneNumber: 'Phone',
  country: 'Country',
  region: 'Region',
  district: 'District',
  companyCurrency: 'Currency',
}

/** True when the platform admin may approve or reject it now (pending, and past the company's own steps). */
const canDecide = (r: ChangeRequest) => r.status === 'PENDING' && (r.approvalStage ?? 'PLATFORM') === 'PLATFORM'

/** The proposed change as an object, or null when there is none or it cannot be read. */
function parsePayload(text?: string | null): Record<string, unknown> | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** A role code as a word: MANAGER → Manager. */
const codeWord = (code: string) => code.charAt(0) + code.slice(1).toLowerCase()

/** One chain level in words: "Head Manager", "Branch Admin · Tanga Branch" or a custom role's name. */
function levelWords(l: Record<string, unknown>): string {
  const branch = typeof l.branchName === 'string' && l.branchName ? ` · ${l.branchName}` : ''
  if (typeof l.roleCode === 'string' && l.roleCode)
    return `${l.where === 'HEAD_BRANCH' ? 'Head' : 'Branch'} ${codeWord(l.roleCode)}${branch}`
  if (typeof l.customRoleName === 'string' && l.customRoleName) return `${l.customRoleName}${branch}`
  return typeof l.levelName === 'string' && l.levelName ? l.levelName : 'A role'
}

/** An action key in words: ACCOUNT_DEACTIVATION → "Account deactivation". */
const actionWords = (key: string) => codeWord(key.replace(/_/g, ' '))

/** Any value in words, for the payload of a change type this page does not draw specially. */
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** The filter tabs: which requests each one shows. */
const TABS = [
  { value: 'mine', label: 'Waiting for you', test: canDecide, empty: 'Nothing is waiting for you' },
  {
    value: 'company',
    label: 'With the company',
    test: (r: ChangeRequest) => r.status === 'PENDING' && !canDecide(r),
    empty: 'No requests waiting inside a company',
  },
  { value: 'approved', label: 'Approved', test: (r: ChangeRequest) => r.status === 'APPROVED', empty: 'No approved requests' },
  { value: 'rejected', label: 'Rejected', test: (r: ChangeRequest) => r.status === 'REJECTED', empty: 'No rejected requests' },
  { value: 'all', label: 'All', test: () => true, empty: 'No change requests yet' },
] as const
/** One tab's key. */
type TabKey = (typeof TABS)[number]['value']

/** What the decision dialog is about: approve or reject this request. */
type Decision = { request: ChangeRequest; status: 'APPROVED' | 'REJECTED' }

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

/** The change type as a badge. */
function TypeBadge({ type }: { type?: string | null }) {
  const t = typeOf(type)
  return (
    <Badge variant="light" color={t.color} radius="sm" size="sm">
      {t.label}
    </Badge>
  )
}

/** The request's state as a badge. */
function StatusBadge({ status }: { status?: string | null }) {
  const s = STATUS[status ?? ''] ?? { label: status ?? '—', color: 'gray' }
  return (
    <Badge variant="light" color={s.color} radius="sm" size="sm">
      {s.label}
    </Badge>
  )
}

/** File types -> file name endings, for the preview window. */
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }

/** True when the request carries a new certificate: a replacement, or a switch to Company. */
const bringsCertificate = (r: ChangeRequest) =>
  r.changeType === 'CERTIFICATE' || (r.changeType === 'BUSINESS_TYPE' && r.newBusinessType === 'COMPANY')

/** The NEW certificate sent with the request, with "View" to check it before deciding. */
function NewCertificateRow({ request: r }: { request: ChangeRequest }) {
  const { data: blob, isLoading, error } = useChangeRequestCertificate(r.id)
  const [open, setOpen] = useState(false)
  const company = r.companyName ?? 'Company'
  // the downloaded file, named after the company, for the preview window
  const file = useMemo(
    () => (blob ? new File([blob], `${company} new certificate.${EXT[blob.type] ?? 'file'}`, { type: blob.type }) : null),
    [blob, company],
  )
  const status = isLoading ? 'Loading…' : error ? 'Could not load the file' : file ? 'Attached' : 'No file attached'

  return (
    <div className="flex items-center gap-3 rounded-md border border-brand/30 bg-brand-subtle/40 px-3 py-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white text-brand-dark">
        <AppIcon name="file-check" size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-gray-800">New certificate</div>
        <div className="text-xs text-gray-500">{status}</div>
      </div>
      <Button size="xs" variant="default" disabled={!file} loading={isLoading} onClick={() => setOpen(true)}>
        View
      </Button>
      <DocumentViewer
        document={open && file ? { title: `New certificate · ${company}`, fileName: file.name, file } : null}
        onClose={() => setOpen(false)}
      />
    </div>
  )
}

// #endregion

// #region Approval history

/** The platform step's name, as the platform admin or the company sees it. */
const PLATFORM_NAME: Record<'platform' | 'company', string> = { platform: 'Platform (you)', company: 'Platform team' }

/** One line of the history. */
type HistoryItem = { key: string; title: string; who?: string | null; reason?: string | null; at?: string | null; color: string; icon: string }

/** The request as a list of steps: asked, each decision (from "reviews", or the last decision when it is missing), waiting. */
function historyOf(r: ChangeRequest, viewer: 'platform' | 'company', chain?: string[] | null): HistoryItem[] {
  const step = (s?: string | null) => {
    const role = stageRole(r, chain, s)
    if (!role) return PLATFORM_NAME[viewer]
    return viewer === 'platform' ? `Company's ${role}` : role
  }
  const items: HistoryItem[] = [
    { key: 'asked', title: 'Requested', who: r.requestedByName, at: r.createdAt, color: 'blue', icon: 'send' },
  ]
  if (r.reviews?.length) {
    r.reviews.forEach((v, i) => {
      const ok = v.action === 'APPROVE'
      items.push({
        key: `review-${i}`,
        title: `${step(v.stage)}: ${ok ? 'approved' : 'rejected'}`,
        who: v.reviewerName,
        reason: v.reason,
        at: v.at,
        color: ok ? 'green' : 'red',
        icon: ok ? 'circle-check' : 'circle-x',
      })
    })
  } else if (r.status === 'APPROVED' || r.status === 'REJECTED') {
    // the backend only gives the last decision today
    const ok = r.status === 'APPROVED'
    items.push({
      key: 'last',
      title: ok ? 'Approved' : 'Rejected',
      who: r.reviewedByName,
      reason: r.rejectionReason,
      at: r.reviewedAt,
      color: ok ? 'green' : 'red',
      icon: ok ? 'circle-check' : 'circle-x',
    })
  }
  if (r.status === 'PENDING') {
    items.push({ key: 'waiting', title: `Waiting for ${step(r.approvalStage).toLowerCase()}`, color: 'yellow', icon: 'hourglass' })
  }
  return items
}

/** The request's steps as a timeline: who asked, each decision with its comment, and who it waits for now. */
export function ApprovalHistory({
  request,
  viewer,
  chain,
}: {
  request: ChangeRequest
  viewer: 'platform' | 'company'
  /** the company's approval chain, to name each company step's role */
  chain?: string[] | null
}) {
  const items = historyOf(request, viewer, chain)
  return (
    <div>
      <Timeline bulletSize={22} lineWidth={2} active={items.length - 1}>
        {items.map((it) => (
          <Timeline.Item key={it.key} color={it.color} bullet={<AppIcon name={it.icon} size={12} />} title={<Text size="sm" fw={500}>{it.title}</Text>}>
            <Text size="xs" c="dimmed">
              {[it.who, it.at ? formatDate(it.at) : null].filter(Boolean).join(' · ') || ' '}
            </Text>
            {it.reason && (
              <Text size="xs" mt={4} className="rounded bg-gray-50 px-2 py-1 italic text-gray-700">
                “{it.reason}”
              </Text>
            )}
          </Timeline.Item>
        ))}
      </Timeline>
    </div>
  )
}

// #endregion

// #region Proposed change

/** What would change if approved: current value next to the new one, or a plain explanation. */
function ProposedChange({ request: r }: { request: ChangeRequest }) {
  const { data: company, isLoading } = usePlatformCompany(r.companyId ?? '')
  const payload = parsePayload(r.payload)

  if (r.changeType === 'PROFILE_UPDATE') {
    const fields = Object.keys(FIELD_LABEL).filter((k) => payload && k in payload)
    if (isLoading) return <Skeleton h={120} radius="md" />
    if (fields.length === 0) return <Text size="sm" c="dimmed">The request does not say which details change.</Text>
    return (
      <div className="overflow-hidden rounded-md border border-gray-200">
        <div className="grid grid-cols-3 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-500">
          <span>Detail</span>
          <span>Now</span>
          <span>After approval</span>
        </div>
        {fields.map((k) => {
          const now = show(company?.[k as keyof typeof company])
          const next = show(payload?.[k])
          return (
            <div key={k} className="grid grid-cols-3 gap-2 border-t border-gray-100 px-3 py-2 text-sm">
              <span className="text-gray-500">{FIELD_LABEL[k]}</span>
              <span className="text-gray-700">{now}</span>
              <span className={now === next ? 'text-gray-700' : 'font-medium text-brand-dark'}>{next}</span>
            </div>
          )
        })}
      </div>
    )
  }

  if (r.changeType === 'BUSINESS_TYPE') {
    return (
      <div className="space-y-2">
        {bringsCertificate(r) && <NewCertificateRow request={r} />}
        <Field label="Now" value={isLoading ? '…' : labelOf(BUSINESS_TYPE_LABEL, company?.businessType)} />
        <Field label="After approval" value={labelOf(BUSINESS_TYPE_LABEL, r.newBusinessType)} />
        <Text size="xs" c="dimmed">
          {r.newBusinessType === 'COMPANY'
            ? 'The company uploaded a registration certificate with this request; it becomes their certificate on approval.'
            : 'On approval the company becomes an Individual account and its registration certificate is removed.'}
        </Text>
      </div>
    )
  }

  if (r.changeType === 'CERTIFICATE') {
    return (
      <div className="space-y-3">
        <Text size="sm" c="dimmed">
          The company uploaded a new registration certificate. It replaces the current one only when you approve; until
          then the current certificate stays in use. Compare the new one with the current one below.
        </Text>
        <NewCertificateRow request={r} />
        {r.companyId && <CompanyFileRow companyId={r.companyId} companyName={r.companyName ?? 'Company'} kind="certificate" />}
      </div>
    )
  }

  if (isDeactivation(r.changeType)) {
    return (
      <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
        <Text size="sm">
          Approving switches the company off and signs all of its users out straight away. Nobody there can sign in
          until it is switched back on. Nothing is deleted.
        </Text>
      </Alert>
    )
  }

  // a chain for one action (approval-hierarchies): which action, and its levels in order (the platform admin last)
  if (r.changeType === 'APPROVAL_HIERARCHY' && Array.isArray(payload?.levels)) {
    const levels = (payload.levels as unknown[]).map((l) => (l && typeof l === 'object' ? (l as Record<string, unknown>) : {}))
    const steps = levels.filter((l) => l.platform !== true).map(levelWords)
    const action = typeof payload.action === 'string' ? actionWords(payload.action) : 'An action'
    const off = payload.needsApproval === false
    return (
      <div className="space-y-2">
        <Field label="Action" value={action} />
        <Field
          label="After approval"
          value={off ? 'No approval' : steps.length ? `${steps.join(' → ')} → Platform admin` : 'Straight to the platform admin'}
        />
        <Text size="xs" c="dimmed">
          These company roles approve this action, in this order, before it reaches you.
        </Text>
      </div>
    )
  }

  // the older company-wide chain: the steps now, next to the steps asked for (the platform admin stays last)
  if (r.changeType === 'APPROVAL_HIERARCHY') {
    const raw: unknown = Array.isArray(payload) ? payload : payload?.roles
    const asked = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
    const words = (chain: string[]) => (chain.length ? `${chain.join(' → ')} → Platform admin` : 'Straight to the platform admin')
    return (
      <div className="space-y-2">
        <Field label="Now" value={isLoading ? '…' : words(company?.approvalHierarchy ?? [])} />
        <Field label="After approval" value={words(asked)} />
        <Text size="xs" c="dimmed">
          These company roles approve sensitive requests (such as deactivating the account), in this order, before they
          reach you.
        </Text>
      </div>
    )
  }

  // role changes (decided inside the company) and any newer type: show what was sent
  return payload ? (
    <div className="space-y-0">
      {Object.entries(payload).map(([k, v]) => (
        <Field key={k} label={k} value={show(v)} />
      ))}
    </div>
  ) : (
    <Text size="sm" c="dimmed">No further details.</Text>
  )
}

// #endregion

// #region Details drawer

/** One request: who asked, when, where it stands, what would change, and Approve / Reject. */
function RequestDrawerBody({
  request: r,
  onDecide,
  onOpenCompany,
}: {
  request: ChangeRequest
  onDecide: (d: Decision) => void
  onOpenCompany: () => void
}) {
  // the company's chain names the role of each company step
  const { data: company } = usePlatformCompany(r.companyId ?? '')
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <TypeBadge type={r.changeType} />
        <StatusBadge status={r.status} />
      </div>

      <div>
        <Text size="sm" fw={600} mb={4}>
          Request
        </Text>
        <Field label="Company" value={r.companyName ?? ''} />
        <Field label="Requested by" value={r.requestedByName ?? ''} />
        <Field label="Requested on" value={formatDate(r.createdAt)} />
        {r.status === 'PENDING' && (
          <Field
            label="Waiting for"
            value={stageRole(r, company?.approvalHierarchy) ? `Company's ${stageRole(r, company?.approvalHierarchy)}` : 'You'}
          />
        )}
      </div>

      <div>
        <Text size="sm" fw={600} mb={8}>
          Approval history
        </Text>
        <ApprovalHistory request={r} viewer="platform" chain={company?.approvalHierarchy} />
      </div>

      <div>
        <Text size="sm" fw={600} mb={8}>
          What changes
        </Text>
        <ProposedChange request={r} />
      </div>

      <Group justify="space-between">
        <Button size="xs" variant="default" leftSection={<AppIcon name="building-2" />} onClick={onOpenCompany} disabled={!r.companyId}>
          Open company
        </Button>
        {canDecide(r) && (
          <Group gap="xs">
            <Button size="xs" variant="light" color="red" onClick={() => onDecide({ request: r, status: 'REJECTED' })}>
              Reject
            </Button>
            <Button
              size="xs"
              color={isDeactivation(r.changeType) ? 'red' : undefined}
              onClick={() => onDecide({ request: r, status: 'APPROVED' })}
            >
              Approve
            </Button>
          </Group>
        )}
      </Group>
    </div>
  )
}

// #endregion

// #region Approve / reject dialog

/** Confirms a decision (with an optional reason) and sends it. Reject and "approve deactivation" have a red button. */
function ReviewDialog({ decision, onClose }: { decision: Decision | null; onClose: () => void }) {
  const review = useReviewChangeRequest()
  const [reason, setReason] = useState('')
  const reject = decision?.status === 'REJECTED'
  const deactivation = isDeactivation(decision?.request.changeType)
  const what = typeOf(decision?.request.changeType).label.toLowerCase()
  const company = decision?.request.companyName ?? 'the company'

  /** Closes and resets the dialog. */
  const close = () => {
    setReason('')
    review.reset()
    onClose()
  }

  /** Sends the decision, then a toast. */
  const confirm = async () => {
    if (!decision) return
    try {
      await review.mutateAsync({ id: decision.request.id, status: decision.status, reason: reason.trim() || undefined })
      if (reject) notifyInfo(`The ${what} request from ${company} was rejected. They have been emailed.`, 'Request rejected')
      else notifySuccess(`The ${what} request from ${company} was approved and applied.`, 'Request approved')
      close()
    } catch {
      // the error is shown in the dialog
    }
  }

  return (
    <Modal opened={!!decision} onClose={close} title={reject ? 'Reject request' : 'Approve request'} centered>
      <Text size="sm">
        {reject
          ? `Reject the ${what} request from ${company}? Nothing changes, and the company is told why.`
          : deactivation
            ? `Approve deactivating ${company}? The company is switched off and all of its users are signed out at once.`
            : `Approve the ${what} request from ${company}? The change is applied straight away and the company is emailed.`}
      </Text>
      <Textarea
        mt="md"
        label="Reason"
        description={reject ? 'Optional, sent to the company' : 'Optional'}
        maxLength={REASON_MAX}
        autosize
        minRows={2}
        value={reason}
        onChange={(e) => setReason(e.currentTarget.value)}
      />
      {review.error && (
        <Alert mt="md" color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
          <Text size="sm">{review.error instanceof Error ? review.error.message : 'The decision could not be saved.'}</Text>
        </Alert>
      )}
      <Group justify="flex-end" mt="lg">
        <Button size="xs" variant="default" onClick={close} disabled={review.isPending}>
          Cancel
        </Button>
        <Button size="xs" color={reject || deactivation ? 'red' : undefined} loading={review.isPending} onClick={() => void confirm()}>
          {reject ? 'Reject' : deactivation ? 'Approve and deactivate' : 'Approve'}
        </Button>
      </Group>
    </Modal>
  )
}

// #endregion

// #region Page

/** The Change Requests page (platform admin). */
export function PlatformChangeRequestsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data = [], isLoading, error } = usePlatformChangeRequests()
  const [tab, setTab] = useState<TabKey>('mine')
  const [decision, setDecision] = useState<Decision | null>(null)

  const current = TABS.find((t) => t.value === tab) ?? TABS[0]
  const shown = data.filter(current.test)

  // ?view=<id> opens the drawer for that request
  const viewId = params.get('view')
  const selected = viewId ? (data.find((r) => r.id === viewId) ?? null) : null
  const openView = (id: string) => setParams({ view: id }, { replace: true })
  const closeView = () => setParams({}, { replace: true })

  /** Opens the decision dialog (the drawer closes so the dialog is not hidden behind it). */
  const decide = (d: Decision) => {
    closeView()
    setDecision(d)
  }

  const columns: CustomTableColumn<ChangeRequest>[] = [
    { accessor: 'companyName', header: 'Company', exportValue: (r) => r.companyName || '—' },
    {
      accessor: 'changeType',
      header: 'Change',
      render: (r) => <TypeBadge type={r.changeType} />,
      exportValue: (r) => typeOf(r.changeType).label,
    },
    {
      accessor: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
      exportValue: (r) => STATUS[r.status ?? '']?.label ?? r.status ?? '—',
    },
    {
      accessor: 'approvalStage',
      header: 'Waiting for',
      exportValue: (r) => (r.status === 'PENDING' ? (STAGE[r.approvalStage ?? 'PLATFORM'] ?? '—') : '—'),
    },
    { accessor: 'requestedByName', header: 'Requested by', exportValue: (r) => r.requestedByName || '—' },
    { accessor: 'createdAt', header: 'Requested', exportValue: (r) => formatDate(r.createdAt) },
    { accessor: 'reviewedByName', header: 'Decided by', exportValue: (r) => r.reviewedByName || '—' },
    { accessor: 'reviewedAt', header: 'Decided', exportValue: (r) => formatDate(r.reviewedAt) },
    {
      // the ⋮ menu holds every action; "id" is only used as the accessor
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (r) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Menu position="bottom-end" shadow="md" width={200} withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Request actions">
                <AppIcon name="ellipsis-vertical" />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item fw={500} leftSection={<AppIcon name="eye" />} onClick={() => openView(r.id)}>
                View details
              </Menu.Item>
              {canDecide(r) && (
                <>
                  <Menu.Divider />
                  <Menu.Item leftSection={<AppIcon name="circle-check" />} onClick={() => decide({ request: r, status: 'APPROVED' })}>
                    Approve
                  </Menu.Item>
                  <Menu.Item color="red" leftSection={<AppIcon name="circle-x" />} onClick={() => decide({ request: r, status: 'REJECTED' })}>
                    Reject
                  </Menu.Item>
                </>
              )}
            </Menu.Dropdown>
          </Menu>
        </div>
      ),
      exportValue: () => '',
    },
  ]

  return (
    <DashboardLayout
      title="Change Requests"
      subtitle="Company changes that need your approval before they apply"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Change Requests' }]}
    >
      <div className="space-y-4">
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{error instanceof Error ? error.message : 'The change requests could not be loaded.'}</Text>
          </Alert>
        )}

        <div className={`${CARD} p-4`}>
          <div className="mb-3">
            <CustomTabs
              ariaLabel="Change request filters"
              className="w-fit p-0"
              value={tab}
              onChange={(value) => setTab(value as TabKey)}
              tabs={TABS.map((t) => ({ value: t.value, label: `${t.label} (${data.filter(t.test).length})` }))}
            />
          </div>

          {isLoading ? (
            <Skeleton h={240} radius="md" />
          ) : (
            <CustomTable<ChangeRequest>
              size="md"
              data={shown}
              columns={columns}
              searchInput
              searchPlaceholder="Search company or person"
              searchKeys={['companyName', 'requestedByName']}
              // filter by company (names found in the list) and by kind of change (shown in words)
              filters={{
                companyName: 'select',
                changeType: Object.entries(TYPE).map(([value, t]) => ({ value, label: t.label })),
                createdAt: 'date',
              }}
              filterLabels={{ companyName: 'Company', changeType: 'Change', createdAt: 'Requested' }}
              defaultSort={{ accessor: 'createdAt', direction: 'desc' }}
              noRecordText={current.empty}
              onRowClick={(row) => openView(row.id)}
              exportCsv
              exportFileName="change-requests"
              print
              printTitle="Change Requests"
            />
          )}
        </div>
      </div>

      <Drawer opened={!!selected} onClose={closeView} position="right" size="lg" title={selected ? typeOf(selected.changeType).label : ''}>
        {selected && (
          <RequestDrawerBody
            request={selected}
            onDecide={decide}
            onOpenCompany={() => selected.companyId && navigate(`/platform/companies/${selected.companyId}`)}
          />
        )}
      </Drawer>

      <ReviewDialog decision={decision} onClose={() => setDecision(null)} />
    </DashboardLayout>
  )
}

// #endregion
