/**
 * ==========================================================================================
 *  APPROVAL HIERARCHY: which actions need approval and who approves them, module → section → action
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ApprovalHierarchyPage}: a Company's Head Branch only (rolesProvider.tsx). Two tabs ({@link SCOPES}):
 *      "Company only" first (private matters, the company's last level decides), then "Platform approval" (company
 *      account matters, the platform admin approves last)
 *   2. {@link ActionTree}: on the left, the tab's modules → sections → actions from {@link APPROVAL_CATALOG}
 *      (e.g. Accounting & Finance → Invoices → Create / Approve / Delete), each with its status (levels or
 *      "No approval"); search and fold a module when the list is long
 *   3. On the right, the picked action: "Needs approval" on or off, the path ({@link PathLine}) and its levels, which
 *      can be added, edited, moved, skipped and removed ({@link LevelDialog} / {@link ConfirmDialog})
 *   4. {@link liveLevels}: Account deactivation is LIVE: its levels are the company profile's approvalHierarchy (up to 2
 *      roles); every change goes with PUT /companies/profile/approval-hierarchy and applies only after the platform
 *      admin approves ({@link proposedChain} shows a change waiting). Company details change is fixed: straight to the
 *      platform admin
 *   5. Every other action is SAMPLE data ({@link SAMPLE_FLOWS}), kept in this browser tab until the backend exists
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Fragment, useMemo, useState } from 'react'
import dayjs from 'dayjs'
import { ActionIcon, Alert, Badge, Button, Menu, Switch, Text, TextInput } from '@mantine/core'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { PageState } from '../../../../components/pageState'
import { TableTotals } from '../../../../components/tableTotals'
import { CustomTabs } from '../../../../components/customTabs'
import { AppIcon } from '../../../../components/appIcon'
import { ArrowTip } from '../../../../components/statsWidgets'
import { useCompanyProfileMutations, useMyChangeRequests, useMyCompany } from '../../../../api/companies'
import { useCompanyRoles } from '../../../../api/users'
import type { ChangeRequest } from '../../../../api/platform'
import { formatTzs } from '../../../../utils/format'
import { notifyError, notifySuccess } from '../../../../utils/notify'
import { usePageAccess } from '../../../auth/usePageAccess'
import { ConfirmDialog, LevelDialog, type LevelInput } from './approvalHierarchyDialogs'
import {
  APPROVAL_CATALOG,
  CATALOG_ENTRIES,
  LIVE_KEY,
  LIVE_MAX_LEVELS,
  SAMPLE_FLOWS,
  type ApprovalFlow,
  type ApprovalLevel,
  type ApprovalScope,
  type CatalogEntry,
} from './approvalHierarchyData'

// #region Helpers

/** The white card every block sits in. */
const CARD = 'rounded-md bg-white shadow-card'

/** The search box shows once a tab has more actions than this. */
const SEARCH_FROM = 8

/** The page's two tabs, by who approves last (Company only first). */
const SCOPES: Record<ApprovalScope, { label: string; icon: string }> = {
  company: { label: 'Company only', icon: 'building-2' },
  platform: { label: 'Platform approval', icon: 'lock-keyhole' },
}

/** Which dialog is open. */
type DialogState = { kind: 'level-create' } | { kind: 'level-edit' | 'level-delete'; id: string } | null

/** No approval: the action happens straight away. */
const NO_FLOW: ApprovalFlow = { needsApproval: false, levels: [] }

/** The role names a live chain-change request asks for ({"roles": [...]} or a plain list). */
function proposedChain(r: ChangeRequest): string[] {
  try {
    const p = JSON.parse(r.payload ?? '[]') as unknown
    const list = Array.isArray(p) ? p : ((p as { roles?: unknown })?.roles ?? [])
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** The live Account deactivation levels, built from the profile's role list. */
function liveLevels(roles: string[]): ApprovalLevel[] {
  return roles.map((role, i) => ({
    id: `${LIVE_KEY}-${i}`,
    levelNo: i + 1,
    levelName: `Step ${i + 1}`,
    requiredRole: role,
    isActive: true,
    minAmount: null,
  }))
}

/** An action's full name, e.g. "Invoices · Approve". */
const nameOf = (e: CatalogEntry) => `${e.section.label} · ${e.op.label}`

/** A small uppercase title inside a card. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.06em]">
      {children}
    </Text>
  )
}

/** Live (runs today), Fixed (cannot be changed) or Sample (shown until the backend exists). */
function KindBadge({ e }: { e: CatalogEntry }) {
  if (!e.op.live)
    return (
      <Badge variant="light" color="orange" radius="sm" size="sm" tt="none">
        Sample
      </Badge>
    )
  if (!e.op.editable)
    return (
      <Badge variant="outline" color="gray" radius="sm" size="sm" tt="none">
        Fixed
      </Badge>
    )
  return (
    <Badge variant="light" color="green" radius="sm" size="sm" tt="none">
      Live
    </Badge>
  )
}

/** The chain as a request travels it: Requested → each level → (Platform admin) → Approved. */
function PathLine({ levels, platform }: { levels: ApprovalLevel[]; platform: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Badge variant="outline" color="gray" radius="sm" size="md" tt="none">
        Requested
      </Badge>
      {levels.map((l) => (
        <Fragment key={l.id}>
          <AppIcon name="chevron-right" className="text-gray-400" />
          <Badge variant="light" color="brand" radius="sm" size="md" tt="none">
            {l.levelName} · {l.requiredRole}
            {l.minAmount ? ` · from ${formatTzs(l.minAmount)}` : ''}
          </Badge>
        </Fragment>
      ))}
      {platform && (
        <>
          <AppIcon name="chevron-right" className="text-gray-400" />
          <Badge
            variant="outline"
            color="gray"
            radius="sm"
            size="md"
            tt="none"
            leftSection={<AppIcon name="lock-keyhole" size={12} />}
          >
            Platform admin
          </Badge>
        </>
      )}
      <AppIcon name="chevron-right" className="text-gray-400" />
      <Badge variant="filled" color="green" radius="sm" size="md" tt="none">
        Approved
      </Badge>
    </div>
  )
}

/** The tab's modules → sections → actions, each action with its status; a module folds open or shut. */
function ActionTree({
  entries,
  selectedKey,
  statusOf,
  search,
  onPick,
}: {
  entries: CatalogEntry[]
  selectedKey: string
  statusOf: (e: CatalogEntry) => { text: string; on: boolean }
  search: string
  onPick: (key: string) => void
}) {
  const [folded, setFolded] = useState<string[]>([])
  const modules = APPROVAL_CATALOG.filter((m) => entries.some((e) => e.module.key === m.key))
  if (modules.length === 0)
    return (
      <Text size="sm" c="dimmed" ta="center" py="md">
        {search.trim() ? `No action matches "${search}"` : 'No action here yet.'}
      </Text>
    )
  return (
    <div className="space-y-3">
      {modules.map((m) => {
        // while searching, every module stays open
        const open = !!search.trim() || !folded.includes(m.key)
        const mine = entries.filter((e) => e.module.key === m.key)
        const sections = m.sections.filter((s) => mine.some((e) => e.section.key === s.key))
        return (
          <div key={m.key} className="overflow-hidden rounded-md border border-gray-200">
            {/* the module */}
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setFolded((f) => (f.includes(m.key) ? f.filter((k) => k !== m.key) : [...f, m.key]))}
              className={`flex w-full items-center gap-2 bg-gray-50 px-3 py-2.5 text-left hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-300 ${
                open ? 'border-b border-gray-200' : ''
              }`}
            >
              <AppIcon name={m.icon} size={15} className="shrink-0 text-gray-600" />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">{m.label}</span>
              {m.planned && (
                <Badge variant="outline" color="gray" radius="sm" size="xs" tt="none">
                  Planned
                </Badge>
              )}
              <AppIcon
                name="chevron-down"
                size={14}
                className={`shrink-0 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`}
              />
            </button>
            {open && (
              <div className="divide-y divide-gray-100">
                {sections.map((s) => {
                  const actions = mine.filter((e) => e.section.key === s.key)
                  return (
                    <div key={s.key} className="px-3 py-2.5">
                      {/* the section */}
                      <div className="flex items-center gap-2">
                        <AppIcon name={s.icon} size={14} className="shrink-0 text-gray-500" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-700">{s.label}</span>
                        <span className="shrink-0 text-[11px] text-gray-400">
                          {actions.length} {actions.length === 1 ? 'action' : 'actions'}
                        </span>
                      </div>
                      {/* its actions, each behind an arrow */}
                      <ul className="mt-1.5 space-y-0.5 pl-3">
                        {actions.map((e) => {
                          const st = statusOf(e)
                          const active = e.op.key === selectedKey
                          return (
                            <li key={e.op.key}>
                              <button
                                type="button"
                                aria-pressed={active}
                                onClick={() => onPick(e.op.key)}
                                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 ${
                                  active ? 'bg-gray-50 font-semibold text-brand' : 'text-gray-800'
                                }`}
                              >
                                <ArrowTip right className={`shrink-0 ${active ? 'text-brand' : 'text-gray-500'}`} />
                                <span className="min-w-0 flex-1 truncate">{e.op.label}</span>
                                {st.on ? (
                                  <Badge variant="light" color="brand" radius="sm" size="xs" tt="none" className="shrink-0">
                                    {st.text}
                                  </Badge>
                                ) : (
                                  <span className="shrink-0 text-[11px] text-gray-400">{st.text}</span>
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// #endregion

// #region Page

/** The Approval Hierarchy page. */
export function ApprovalHierarchyPage() {
  const companyQuery = useMyCompany()
  const { data: requests = [] } = useMyChangeRequests()
  const { data: roles = [], isLoading: rolesLoading } = useCompanyRoles()
  const { setApprovalChain } = useCompanyProfileMutations()
  const { canEdit, canDelete } = usePageAccess('administration', 'approval-hierarchy')

  // SAMPLE ONLY: the company-only chains, kept in this browser tab
  const [flows, setFlows] = useState<Record<string, ApprovalFlow>>(SAMPLE_FLOWS)
  const [scope, setScope] = useState<ApprovalScope>('company')
  // the first action of the first tab
  const [selectedKey, setSelectedKey] = useState(
    () => CATALOG_ENTRIES.find((e) => e.module.scope === 'company')?.op.key ?? LIVE_KEY,
  )
  const [dialog, setDialog] = useState<DialogState>(null)
  const [search, setSearch] = useState('')

  const live = useMemo(() => liveLevels(companyQuery.data?.approvalHierarchy ?? []), [companyQuery.data])
  // a live chain change sent and not decided yet: the deactivation chain waits for the platform admin
  const waiting = requests.find((r) => r.changeType === 'APPROVAL_HIERARCHY' && r.status === 'PENDING')
  // the company's Head Branch roles (custom ones included)
  const roleNames = useMemo(
    () => [...new Set(roles.filter((r) => !r.branchId).map((r) => r.roleName))].sort((a, b) => a.localeCompare(b)),
    [roles],
  )

  /** An action's chain: live from the profile, fixed, or the sample. */
  const flowOf = (key: string): ApprovalFlow =>
    key === LIVE_KEY
      ? { needsApproval: true, levels: live }
      : key === 'PROFILE_UPDATE'
        ? { needsApproval: true, levels: [] }
        : (flows[key] ?? NO_FLOW)

  /** The short status beside an action in the tree. */
  const statusOf = (e: CatalogEntry) => {
    if (!e.op.editable) return { text: 'Platform only', on: true }
    const f = flowOf(e.op.key)
    if (!f.needsApproval) return { text: 'No approval', on: false }
    const n = f.levels.filter((l) => l.isActive).length
    if (n === 0) return { text: e.module.scope === 'platform' ? 'Platform only' : 'No levels', on: e.module.scope === 'platform' }
    return { text: `${n} ${n === 1 ? 'level' : 'levels'}`, on: true }
  }

  const inScope = CATALOG_ENTRIES.filter((e) => e.module.scope === scope)
  const q = search.trim().toLowerCase()
  const shown = q
    ? inScope.filter((e) => `${e.module.label} ${e.section.label} ${e.op.label}`.toLowerCase().includes(q))
    : inScope
  const selected = inScope.find((e) => e.op.key === selectedKey) ?? inScope[0]
  const flow = flowOf(selected.op.key)
  const current = [...flow.levels].sort((a, b) => a.levelNo - b.levelNo)
  const chain = current.filter((l) => l.isActive)
  const platform = selected.module.scope === 'platform'
  const isLive = selected.op.key === LIVE_KEY
  const editing = dialog && 'id' in dialog ? current.find((l) => l.id === dialog.id) : undefined
  const needing = inScope.filter((e) => flowOf(e.op.key).needsApproval).length
  // the role list for a level: the company's roles, plus a sample role that is not one of them yet
  const levelRoles = editing && !roleNames.includes(editing.requiredRole) ? [...roleNames, editing.requiredRole] : roleNames

  // the live chain is locked while a change waits, and has at most 2 levels
  const liveLocked = isLive && !!waiting
  const addBlock = !selected.op.editable
    ? 'The system does not support company steps for this action yet.'
    : liveLocked
      ? 'A change is waiting for the platform admin.'
      : isLive && current.length >= LIVE_MAX_LEVELS
        ? `Account deactivation allows at most ${LIVE_MAX_LEVELS} levels.`
        : null

  /** Sends the live chain (role names in order) for platform approval, then a toast. */
  const sendLive = async (nextRoles: string[]) => {
    try {
      await setApprovalChain.mutateAsync(nextRoles)
      notifySuccess('Sent to the platform admin. The new chain applies once they approve it.')
      setDialog(null)
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'The change could not be sent.')
    }
  }

  /** Changes a sample action's chain. */
  const setSample = (key: string, change: (f: ApprovalFlow) => ApprovalFlow) =>
    setFlows((all) => ({ ...all, [key]: change(all[key] ?? NO_FLOW) }))

  /** Puts levels back in 1, 2, 3 order. */
  const renumber = (list: ApprovalLevel[]) => list.map((l, i) => ({ ...l, levelNo: i + 1 }))

  /** Switches "Needs approval" on or off for a sample action. */
  const toggleApproval = (on: boolean) => {
    setSample(selected.op.key, (f) => ({ ...f, needsApproval: on }))
    notifySuccess(on ? `${nameOf(selected)} now needs approval.` : `${nameOf(selected)} no longer needs approval.`)
  }

  /** Adds or edits a level: live levels go to the platform admin, sample levels change here. */
  const saveLevel = (input: LevelInput) => {
    if (isLive) {
      const nextRoles = current.map((l) => l.requiredRole)
      if (editing) nextRoles[editing.levelNo - 1] = input.requiredRole
      else nextRoles.push(input.requiredRole)
      if (new Set(nextRoles).size !== nextRoles.length) {
        notifyError(`${input.requiredRole} is already a level of this chain.`)
        return
      }
      void sendLive(nextRoles)
      return
    }
    setSample(selected.op.key, (f) => ({
      ...f,
      levels: editing
        ? f.levels.map((l) => (l.id === editing.id ? { ...l, ...input } : l))
        : [...f.levels, { id: `level-${Date.now()}`, levelNo: f.levels.length + 1, isActive: true, ...input }],
    }))
    notifySuccess(editing ? `${input.levelName} saved.` : `${input.levelName} added.`)
    setDialog(null)
  }

  /** Removes a level (live: sends the shorter chain for approval). */
  const removeLevel = (level: ApprovalLevel) => {
    if (isLive) {
      void sendLive(current.filter((l) => l.id !== level.id).map((l) => l.requiredRole))
      return
    }
    setSample(selected.op.key, (f) => ({ ...f, levels: renumber(f.levels.filter((l) => l.id !== level.id)) }))
    notifySuccess(`${level.levelName} removed.`)
    setDialog(null)
  }

  /** Moves a level one place up or down (live: sends the new order for approval). */
  const moveLevel = (level: ApprovalLevel, by: -1 | 1) => {
    const order = [...current]
    const i = order.findIndex((l) => l.id === level.id)
    const j = i + by
    if (j < 0 || j >= order.length) return
    ;[order[i], order[j]] = [order[j], order[i]]
    if (isLive) {
      void sendLive(order.map((l) => l.requiredRole))
      return
    }
    setSample(selected.op.key, (f) => ({ ...f, levels: renumber(order) }))
  }

  return (
    <DashboardLayout
      title="Approval Hierarchy"
      subtitle="Which actions need approval, and who approves them in what order"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Approval Hierarchy' }]}
    >
      <PageState
        loading={companyQuery.isLoading}
        error={companyQuery.error instanceof Error ? companyQuery.error.message : null}
        onRetry={() => void companyQuery.refetch()}
      >
        <div className="space-y-4">
          <CustomTabs
            ariaLabel="Approval groups"
            className="w-fit p-0"
            value={scope}
            onChange={(v) => {
              setScope(v as ApprovalScope)
              setSearch('')
            }}
            tabs={(Object.keys(SCOPES) as ApprovalScope[]).map((k) => ({
              value: k,
              label: SCOPES[k].label,
              icon: SCOPES[k].icon,
              count: CATALOG_ENTRIES.filter((e) => e.module.scope === k).length,
            }))}
          />
          <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
            {/* the actions, module → section → action */}
            <div className={`${CARD} p-4`}>
              <div>
                <TableTotals
                  items={[
                    { label: 'Actions', value: inScope.length },
                    { label: 'Need approval', value: needing, tone: 'good' },
                    { label: 'No approval', value: inScope.length - needing },
                  ]}
                />
              </div>
              {inScope.length > SEARCH_FROM && (
                <TextInput
                  size="xs"
                  mt="sm"
                  placeholder="Search module, section or action"
                  leftSection={<AppIcon name="search" size={14} />}
                  value={search}
                  onChange={(e) => setSearch(e.currentTarget.value)}
                />
              )}
              <div className="mt-3 max-h-[65vh] overflow-y-auto pr-1">
                <ActionTree
                  entries={shown}
                  selectedKey={selected.op.key}
                  statusOf={statusOf}
                  search={search}
                  onPick={setSelectedKey}
                />
              </div>
            </div>

            {/* the picked action */}
            <div className={`${CARD} p-5`}>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-gray-500">
                    <AppIcon name={selected.module.icon} size={13} />
                    <span className="truncate">
                      {selected.module.label} › {selected.section.label}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-base font-semibold text-gray-800">{nameOf(selected)}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <KindBadge e={selected} />
                    {selected.module.planned && (
                      <Badge variant="outline" color="gray" radius="sm" size="sm" tt="none">
                        Module planned
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {!selected.op.required && canEdit && (
                    <Switch
                      label="Needs approval"
                      checked={flow.needsApproval}
                      onChange={(e) => toggleApproval(e.currentTarget.checked)}
                    />
                  )}
                  {canEdit && flow.needsApproval && (
                    <Button
                      size="xs"
                      leftSection={<AppIcon name="plus" />}
                      disabled={!!addBlock || rolesLoading}
                      title={addBlock ?? undefined}
                      onClick={() => setDialog({ kind: 'level-create' })}
                    >
                      Add level
                    </Button>
                  )}
                </div>
              </div>

              {isLive && waiting && (
                <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />} mb="md">
                  <Text size="sm">
                    A change is waiting for the platform admin:{' '}
                    <b>{proposedChain(waiting).join(' → ') || 'no internal levels'}</b> (sent{' '}
                    {dayjs(waiting.createdAt).format('D MMM YYYY')}). The levels below stay in force until it is approved.
                  </Text>
                </Alert>
              )}

              {!flow.needsApproval ? (
                <div className="rounded-md border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
                  <b>No approval.</b> {nameOf(selected)} happens straight away for anyone allowed to do it.
                  {canEdit && ' Switch on "Needs approval" to add a chain.'}
                </div>
              ) : (
                <>
                  <div className="mb-5">
                    <SectionTitle>The path of a request</SectionTitle>
                    {chain.length === 0 && !platform ? (
                      <div className="mt-2 rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
                        No active level yet, so nothing can be approved. Add a level.
                      </div>
                    ) : (
                      <PathLine levels={chain} platform={platform} />
                    )}
                  </div>

                  <div>
                    <SectionTitle>{`Levels (${current.length})`}</SectionTitle>
                    <p className="mb-3 mt-1 text-xs text-gray-500">
                      Each level approves in order; a rejection at any level stops the request.
                      {platform ? ' The platform admin always approves last.' : " The last level's approval is final."}
                      {!selected.op.live && ' A skipped level is kept but not asked.'}
                    </p>
                    {current.length === 0 ? (
                      <div className="rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
                        {!selected.op.editable
                          ? 'No company steps: requests go straight to the platform admin. Company steps come once the system supports them.'
                          : platform
                            ? 'No internal levels: requests go straight to the platform admin.'
                            : 'No levels yet.'}
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {current.map((l, i) => (
                          <li
                            key={l.id}
                            className={`flex flex-wrap items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 ${l.isActive ? '' : 'opacity-60'}`}
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
                              {l.levelNo}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-medium text-gray-800">{l.levelName}</span>
                                {!l.isActive && (
                                  <Badge variant="light" color="gray" radius="sm" size="xs" tt="none">
                                    Skipped
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-gray-500">
                                Approved by <span className="font-medium text-gray-700">{l.requiredRole}</span>
                                {l.minAmount ? ` · from ${formatTzs(l.minAmount)}` : ''}
                              </div>
                            </div>
                            {canEdit && (
                              <div className="flex items-center gap-1">
                                <ActionIcon
                                  variant="subtle"
                                  color="gray"
                                  size="sm"
                                  aria-label={`Move ${l.levelName} up`}
                                  disabled={i === 0 || liveLocked}
                                  onClick={() => moveLevel(l, -1)}
                                >
                                  <AppIcon name="arrow-up" size={14} />
                                </ActionIcon>
                                <ActionIcon
                                  variant="subtle"
                                  color="gray"
                                  size="sm"
                                  aria-label={`Move ${l.levelName} down`}
                                  disabled={i === current.length - 1 || liveLocked}
                                  onClick={() => moveLevel(l, 1)}
                                >
                                  <AppIcon name="arrow-down" size={14} />
                                </ActionIcon>
                                <Menu position="bottom-end" shadow="md" width={180}>
                                  <Menu.Target>
                                    <ActionIcon
                                      variant="subtle"
                                      color="gray"
                                      size="sm"
                                      aria-label={`Actions for ${l.levelName}`}
                                      disabled={liveLocked}
                                    >
                                      <AppIcon name="ellipsis-vertical" />
                                    </ActionIcon>
                                  </Menu.Target>
                                  <Menu.Dropdown>
                                    <Menu.Item
                                      leftSection={<AppIcon name="pencil" />}
                                      onClick={() => setDialog({ kind: 'level-edit', id: l.id })}
                                    >
                                      Edit
                                    </Menu.Item>
                                    {!selected.op.live && (
                                      <Menu.Item
                                        leftSection={<AppIcon name={l.isActive ? 'circle-x' : 'circle-check'} />}
                                        onClick={() =>
                                          setSample(selected.op.key, (f) => ({
                                            ...f,
                                            levels: f.levels.map((x) => (x.id === l.id ? { ...x, isActive: !x.isActive } : x)),
                                          }))
                                        }
                                      >
                                        {l.isActive ? 'Skip' : 'Use again'}
                                      </Menu.Item>
                                    )}
                                    {canDelete && (
                                      <>
                                        <Menu.Divider />
                                        <Menu.Item
                                          color="red"
                                          leftSection={<AppIcon name="trash" />}
                                          onClick={() => setDialog({ kind: 'level-delete', id: l.id })}
                                        >
                                          Remove
                                        </Menu.Item>
                                      </>
                                    )}
                                  </Menu.Dropdown>
                                </Menu>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* key: a fresh form each time the dialog opens */}
        <LevelDialog
          key={
            dialog?.kind === 'level-create' || dialog?.kind === 'level-edit'
              ? `${dialog.kind}-${editing?.id ?? 'new'}`
              : 'l-closed'
          }
          opened={dialog?.kind === 'level-create' || dialog?.kind === 'level-edit'}
          start={
            editing
              ? { levelName: editing.levelName, requiredRole: editing.requiredRole, minAmount: editing.minAmount }
              : undefined
          }
          roleNames={levelRoles}
          money={selected.op.money}
          fixedName={isLive ? (editing?.levelName ?? `Step ${current.length + 1}`) : undefined}
          saving={setApprovalChain.isPending}
          note={isLive ? 'This goes to the platform admin; it applies once they approve it.' : undefined}
          onClose={() => setDialog(null)}
          onSave={saveLevel}
        />
        <ConfirmDialog
          opened={dialog?.kind === 'level-delete'}
          title={`Remove ${editing?.levelName ?? 'this level'}?`}
          message={
            isLive
              ? 'The shorter chain is sent to the platform admin; the level stays until they approve.'
              : 'The level is removed and the others move up.'
          }
          confirmLabel="Remove level"
          danger
          saving={setApprovalChain.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => editing && removeLevel(editing)}
        />
      </PageState>
    </DashboardLayout>
  )
}

// #endregion
