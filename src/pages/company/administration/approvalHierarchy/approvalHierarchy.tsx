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
 *   2. {@link ActionTree}: on the left, the tab's modules → sections → actions, built from the server's list
 *      (useApprovalActions → {@link buildCatalog}), each with its status (levels or "No approval"); search and fold a
 *      module when the list is long
 *   3. On the right, the picked action: "Needs approval" on or off, the path ({@link PathLine}) and its levels, which
 *      can be added, edited, moved and removed ({@link LevelDialog} / {@link ConfirmDialog}). Levels come from the
 *      saved chains (useActionChains → {@link toFlow})
 *   4. Saving ({@link ApprovalHierarchyPage}): every change sends the action's whole chain (useSaveChain, Head Admin only). Company-only
 *      actions apply at once; platform actions get the platform admin as the last level and wait for them, and the
 *      chain is locked while a change waits
 *   5. Turning "Needs approval" off removes every level, so it asks first (red button)
 *   6. Accounting actions are SAMPLE ONLY ({@link SAMPLE_FLOWS}): edited in this browser tab, never sent to the API,
 *      until the accounting modules are built
 *   7. {@link SystemFlows}: Users → Role change / Branch transfer come with default chains: each case ({@link FLOW_TABLES})
 *      is shown as a short read-only path (Requested › approvers › Approved), with no rules or notes. Each group
 *      (e.g. "Branch to branch") folds open and shut; the first starts open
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
import { useMyChangeRequests } from '../../../../api/companies'
import { useCompanyRoles } from '../../../../api/users'
import { useActionChains, useApprovalActions, useSaveChain } from '../../../../api/approvalChains'
import { formatTzs } from '../../../../utils/format'
import { notifyError, notifySuccess } from '../../../../utils/notify'
import { usePageAccess } from '../../../auth/usePageAccess'
import { ConfirmDialog, LevelDialog, type LevelInput } from './approvalHierarchyDialogs'
import {
  MAX_LEVELS,
  SAMPLE_FLOWS,
  approverOptions,
  buildCatalog,
  entriesOf,
  toFlow,
  toLevelBody,
  type ApprovalFlow,
  type ApprovalLevel,
  type ApprovalModule,
  type ApprovalScope,
  type CatalogEntry,
} from './approvalHierarchyData'
import { FLOW_TABLES, stepLabel } from '../users/roleChangeFlows'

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
type DialogState =
  | { kind: 'level-create' | 'approval-off' }
  | { kind: 'level-edit' | 'level-delete'; id: string }
  | null

/** Who approves a level, with its pinned branch if it has one. */
const approverText = (l: ApprovalLevel) => (l.branchName ? `${l.approver} · ${l.branchName}` : l.approver)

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

/** Sample (feature not built yet) or Live; role change and branch transfer (default chains) show no badge. */
function KindBadge({ e }: { e: CatalogEntry }) {
  if (e.op.system) return null
  if (e.op.sample)
    return (
      <Badge variant="light" color="orange" radius="sm" size="sm" tt="none">
        Sample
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
            {l.levelName} · {approverText(l)}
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
  catalog,
  entries,
  selectedKey,
  statusOf,
  search,
  onPick,
}: {
  catalog: ApprovalModule[]
  entries: CatalogEntry[]
  selectedKey: string
  statusOf: (e: CatalogEntry) => { text: string; on: boolean }
  search: string
  onPick: (key: string) => void
}) {
  const [folded, setFolded] = useState<string[]>([])
  const modules = catalog.filter((m) => entries.some((e) => e.module.key === m.key))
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

/** The tables a system action shows: role change = A1, A2; branch transfer = B, C, D. */
const SYSTEM_TABLES: Record<string, string[]> = { USER_ROLE_CHANGE: ['A1', 'A2'], USER_BRANCH_MOVE: ['B', 'C', 'D'] }

/** A system-set chain: each group folds open and shut, each case a short path (Requested › approvers › Approved). */
function SystemFlows({ opKey }: { opKey: string }) {
  const tables = FLOW_TABLES.filter((t) => (SYSTEM_TABLES[opKey] ?? []).includes(t.key))
  // the first group starts open
  const [open, setOpen] = useState<string[]>(() => tables.slice(0, 1).map((t) => t.key))
  const toggle = (key: string) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]))
  return (
    <div className="space-y-3">
      {tables.map((t) => {
        const shown = open.includes(t.key)
        return (
        <div key={t.key} className="overflow-hidden rounded-md border border-gray-200">
          <button
            type="button"
            aria-expanded={shown}
            onClick={() => toggle(t.key)}
            className={`flex w-full items-center gap-2 bg-gray-50 px-3 py-2.5 text-left hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-300 ${
              shown ? 'border-b border-gray-200' : ''
            }`}
          >
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">{t.title}</span>
            <span className="shrink-0 text-[11px] text-gray-400">
              {t.rows.length} {t.rows.length === 1 ? 'case' : 'cases'}
            </span>
            <AppIcon
              name="chevron-down"
              size={14}
              className={`shrink-0 text-gray-400 transition-transform ${shown ? '' : '-rotate-90'}`}
            />
          </button>
          {shown && (
          <ul className="space-y-3 px-3 py-3">
            {t.rows.map((r) => (
              <li key={r.who}>
                <div className="text-sm font-medium text-gray-800">{r.who}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant="outline" color="gray" radius="sm" size="md" tt="none">
                    Requested
                  </Badge>
                  {r.steps.map((st, i) => (
                    <Fragment key={`${r.who}-${i}`}>
                      <AppIcon name="chevron-right" className="text-gray-400" />
                      <Badge variant="light" color="brand" radius="sm" size="md" tt="none">
                        {stepLabel(st)}
                      </Badge>
                    </Fragment>
                  ))}
                  <AppIcon name="chevron-right" className="text-gray-400" />
                  <Badge variant="filled" color="green" radius="sm" size="md" tt="none">
                    Approved
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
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
  const actionsQuery = useApprovalActions()
  const chainsQuery = useActionChains()
  const { data: requests = [] } = useMyChangeRequests()
  const { data: roles = [], isLoading: rolesLoading } = useCompanyRoles()
  const saveChain = useSaveChain()
  const { canEdit, canDelete } = usePageAccess('administration', 'approval-hierarchy')

  const catalog = useMemo(() => buildCatalog(actionsQuery.data ?? []), [actionsQuery.data])
  const entries = useMemo(() => entriesOf(catalog), [catalog])
  const options = useMemo(() => approverOptions(roles), [roles])
  const [scope, setScope] = useState<ApprovalScope>('company')
  const [selectedKey, setSelectedKey] = useState('')
  const [dialog, setDialog] = useState<DialogState>(null)
  const [search, setSearch] = useState('')
  // SAMPLE ONLY: the accounting chains, kept in this browser tab
  const [samples, setSamples] = useState<Record<string, ApprovalFlow>>(SAMPLE_FLOWS)

  // a chain change sent to the platform admin and not decided yet (for its date)
  const waiting = requests.find((r) => r.changeType === 'APPROVAL_HIERARCHY' && r.status === 'PENDING')

  /** An action's chain as saved; a platform action always needs approval (at least the platform admin). */
  const flowOf = (e: CatalogEntry): ApprovalFlow => {
    if (e.op.sample) return samples[e.op.key] ?? { needsApproval: false, levels: [], pending: false }
    const f = toFlow(chainsQuery.data?.find((c) => c.action === e.op.key))
    return e.op.required ? { ...f, needsApproval: true } : f
  }

  /** The short status beside an action in the tree. */
  const statusOf = (e: CatalogEntry) => {
    if (e.op.system) return { text: 'Default', on: true }
    const f = flowOf(e)
    if (!f.needsApproval) return { text: 'No approval', on: false }
    const n = f.levels.length
    if (n === 0) return { text: e.module.scope === 'platform' ? 'Platform only' : 'No levels', on: e.module.scope === 'platform' }
    return { text: `${n} ${n === 1 ? 'level' : 'levels'}`, on: true }
  }

  const inScope = entries.filter((e) => e.module.scope === scope)
  const q = search.trim().toLowerCase()
  const shown = q
    ? inScope.filter((e) => `${e.module.label} ${e.section.label} ${e.op.label}`.toLowerCase().includes(q))
    : inScope
  const selected: CatalogEntry | undefined = inScope.find((e) => e.op.key === selectedKey) ?? inScope[0]
  const flow: ApprovalFlow = selected ? flowOf(selected) : { needsApproval: false, levels: [], pending: false }
  const current = flow.levels
  const platform = selected?.module.scope === 'platform'
  const locked = flow.pending
  const editing = dialog && 'id' in dialog ? current.find((l) => l.id === dialog.id) : undefined
  // a system-set action (role change, transfer) always needs approval
  const needing = inScope.filter((e) => e.op.system || flowOf(e).needsApproval).length
  // the approver list, plus a saved approver that is no longer one of the company's roles
  const labels = options.map((o) => o.label)
  const levelRoles = editing && !labels.includes(editing.approver) ? [...labels, editing.approver] : labels

  const addBlock = !selected?.op.editable
    ? 'This chain uses the default rules.'
    : locked
      ? 'A change is waiting for the platform admin.'
      : current.length >= MAX_LEVELS
        ? `A chain can have at most ${MAX_LEVELS} levels.`
        : null

  /** Sends the action's whole chain, then a toast; platform actions get the platform admin as the last level. */
  const save = async (levels: ApprovalLevel[], needsApproval: boolean, done: string) => {
    if (!selected) return
    if (selected.op.sample) {
      const key = selected.op.key
      const renumbered = levels.map((l, i) => ({ ...l, id: l.id === 'new' ? `${key}-${Date.now()}` : l.id, levelNo: i + 1 }))
      setSamples((all) => ({ ...all, [key]: { needsApproval, levels: renumbered, pending: false } }))
      notifySuccess(`${done} (sample only, not saved)`)
      setDialog(null)
      return
    }
    const body = levels.map((l) => toLevelBody(l, selected.op.money))
    if (platform) body.push({ levelName: 'Platform admin', platform: true, minAmount: null })
    try {
      const res = await saveChain.mutateAsync({ action: selected.op.key, needsApproval, levels: body })
      notifySuccess(res.waiting ? 'Sent to the platform admin. The new chain applies once they approve it.' : done)
      setDialog(null)
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'The chain could not be saved.')
    }
  }

  /** "Needs approval": on opens the first level (nothing is saved without one); off asks first. */
  const toggleApproval = (on: boolean) => setDialog({ kind: on ? 'level-create' : 'approval-off' })

  /** Adds or edits a level; an edited level keeps its pinned branch while its approver stays the same. */
  const saveLevel = (input: LevelInput) => {
    if (!selected) return
    const opt = options.find((o) => o.label === input.requiredRole)
    const keep = editing && editing.approver === input.requiredRole
    const who = keep
      ? editing
      : {
          roleCode: opt?.roleCode ?? null,
          customRoleName: opt?.customRoleName ?? null,
          where: opt?.where ?? ('HEAD_BRANCH' as const),
          branchId: null,
          branchName: null,
        }
    const level: ApprovalLevel = {
      ...who,
      id: editing?.id ?? 'new',
      levelNo: 0,
      levelName: input.levelName,
      approver: input.requiredRole,
      minAmount: input.minAmount,
    }
    const next = editing ? current.map((l) => (l.id === editing.id ? level : l)) : [...current, level]
    void save(next, true, editing ? `${input.levelName} saved.` : `${input.levelName} added.`)
  }

  /** Removes a level; the last one gone means no approval (a platform action keeps the platform admin). */
  const removeLevel = (level: ApprovalLevel) => {
    const next = current.filter((l) => l.id !== level.id)
    void save(next, next.length > 0 || platform, `${level.levelName} removed.`)
  }

  /** Moves a level one place up or down. */
  const moveLevel = (level: ApprovalLevel, by: -1 | 1) => {
    const order = [...current]
    const i = order.findIndex((l) => l.id === level.id)
    const j = i + by
    if (j < 0 || j >= order.length) return
    ;[order[i], order[j]] = [order[j], order[i]]
    void save(order, true, `${level.levelName} moved.`)
  }

  const loadError = actionsQuery.error ?? chainsQuery.error

  return (
    <DashboardLayout
      title="Approval Hierarchy"
      subtitle="Which actions need approval, and who approves them in what order"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Approval Hierarchy' }]}
    >
      <PageState
        loading={actionsQuery.isLoading || chainsQuery.isLoading}
        error={loadError instanceof Error ? loadError.message : null}
        onRetry={() => {
          void actionsQuery.refetch()
          void chainsQuery.refetch()
        }}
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
              count: entries.filter((e) => e.module.scope === k).length,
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
                  catalog={catalog}
                  entries={shown}
                  selectedKey={selected?.op.key ?? ''}
                  statusOf={statusOf}
                  search={search}
                  onPick={setSelectedKey}
                />
              </div>
            </div>

            {/* the picked action */}
            {!selected ? (
              <div className={`${CARD} p-5 text-center text-sm text-gray-500`}>No action in this group yet.</div>
            ) : (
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
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {!selected.op.required && canEdit && (
                      <Switch
                        label="Needs approval"
                        checked={flow.needsApproval}
                        disabled={locked || saveChain.isPending}
                        onChange={(e) => toggleApproval(e.currentTarget.checked)}
                      />
                    )}
                    {canEdit && flow.needsApproval && !selected.op.system && (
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

                {locked && (
                  <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />} mb="md">
                    <Text size="sm">
                      A change to this chain is waiting for the platform admin
                      {waiting ? ` (sent ${dayjs(waiting.createdAt).format('D MMM YYYY')})` : ''}. The levels below
                      stay in force until it is approved.
                    </Text>
                  </Alert>
                )}

                {selected.op.sample && (
                  <Alert color="orange" variant="light" icon={<AppIcon name="info" />} mb="md">
                    <Text size="sm">
                      Sample only: {selected.section.label} is not built yet, so this chain stays in this browser tab and
                      is not saved.
                    </Text>
                  </Alert>
                )}

                {selected.op.system ? (
                  <SystemFlows key={selected.op.key} opKey={selected.op.key} />
                ) : !flow.needsApproval ? (
                  <div className="rounded-md border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
                    <b>No approval.</b> {nameOf(selected)} happens straight away for anyone allowed to do it.
                    {canEdit && ' Switch on "Needs approval" to add a chain.'}
                  </div>
                ) : (
                  <>
                    <div className="mb-5">
                      <SectionTitle>The path of a request</SectionTitle>
                      {current.length === 0 && !platform ? (
                        <div className="mt-2 rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
                          No level yet, so nothing can be approved. Add a level.
                        </div>
                      ) : (
                        <PathLine levels={current} platform={platform} />
                      )}
                    </div>

                    <div>
                      <SectionTitle>{`Levels (${current.length})`}</SectionTitle>
                      <p className="mb-3 mt-1 text-xs text-gray-500">
                        Each level approves in order; a rejection at any level stops the request. Branch roles approve
                        in the request's own branch, Head roles at head office.
                        {platform ? ' The platform admin always approves last.' : " The last level's approval is final."}
                      </p>
                      {current.length === 0 ? (
                        <div className="rounded-md border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500">
                          {platform ? 'No company levels: requests go straight to the platform admin.' : 'No levels yet.'}
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {current.map((l, i) => (
                            <li
                              key={l.id}
                              className="flex flex-wrap items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5"
                            >
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
                                {l.levelNo}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-gray-800">{l.levelName}</span>
                                <div className="text-xs text-gray-500">
                                  Approved by <span className="font-medium text-gray-700">{approverText(l)}</span>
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
                                    disabled={i === 0 || locked || saveChain.isPending}
                                    onClick={() => moveLevel(l, -1)}
                                  >
                                    <AppIcon name="arrow-up" size={14} />
                                  </ActionIcon>
                                  <ActionIcon
                                    variant="subtle"
                                    color="gray"
                                    size="sm"
                                    aria-label={`Move ${l.levelName} down`}
                                    disabled={i === current.length - 1 || locked || saveChain.isPending}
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
                                        disabled={locked}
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
            )}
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
              ? { levelName: editing.levelName, requiredRole: editing.approver, minAmount: editing.minAmount }
              : undefined
          }
          roleNames={levelRoles}
          money={!!selected?.op.money}
          saving={saveChain.isPending}
          note={
            selected?.op.sample
              ? 'Sample only: kept in this browser tab, not saved.'
              : platform
              ? 'This goes to the platform admin; it applies once they approve it.'
              : "Branch roles approve in the request's own branch; Head roles at head office. It applies at once."
          }
          onClose={() => setDialog(null)}
          onSave={saveLevel}
        />
        <ConfirmDialog
          opened={dialog?.kind === 'level-delete'}
          title={`Remove ${editing?.levelName ?? 'this level'}?`}
          message={
            platform
              ? 'The shorter chain is sent to the platform admin; the level stays until they approve.'
              : current.length === 1
                ? 'This is the only level, so the action will no longer need approval.'
                : 'The level is removed and the others move up.'
          }
          confirmLabel="Remove level"
          danger
          saving={saveChain.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => editing && removeLevel(editing)}
        />
        <ConfirmDialog
          opened={dialog?.kind === 'approval-off'}
          title={selected ? `Stop approvals for ${nameOf(selected)}?` : 'Stop approvals?'}
          message={`All ${current.length} ${current.length === 1 ? 'level is' : 'levels are'} removed, and the action happens straight away for anyone allowed to do it.`}
          confirmLabel="Stop approvals"
          danger
          saving={saveChain.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() => void save([], false, selected ? `${nameOf(selected)} no longer needs approval.` : 'Saved.')}
        />
      </PageState>
    </DashboardLayout>
  )
}

// #endregion
