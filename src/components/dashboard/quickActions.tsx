/**
 * ==========================================================================================
 *  QUICK ACTIONS: the dashboard's one-click finance shortcuts (new invoice, pay supplier...)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ACTIONS}: every shortcut, each with the permission it needs
 *   2. {@link QuickActions}: keeps the ones the role may use and shows the pinned ones as tiles (up to 12)
 *   3. {@link countFor}: a red count on "To do" shortcuts when something is waiting
 *   4. "More actions" opens all of them; "Customize" reorders the pins (remembered in this browser)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ActionIcon, Button, Modal, Text, TextInput, Tooltip } from '@mantine/core'
import { AppIcon } from '../appIcon'
import { useRoles } from '../../pages/company/administration/roles/rolesContext'
import { useAuth } from '../../auth/authContext'
import { SAMPLE_BILLS_TO_APPROVE, SAMPLE_DRAFT_JOURNALS, SAMPLE_OVERDUE_INVOICES } from '../../pages/company/financeSample'

// #region Actions

// The dashboard's "Quick actions", built to scale to many actions:
// - the card always shows at most MAX_PINNED tiles (six lines of two), so it never grows taller on its own
// - "More actions" opens a panel below the tiles (pushing the page down) with every action the role may
//   do: searchable, grouped in columns, ★ to pin one to the tiles. It always starts closed and closes on a click.
// - "Customize" reorders or removes the pinned ones; pins are remembered per user in this browser
// Each action needs its permission (the same as the sidebar and the pages), so every role sees its own set.

type Group = 'Create' | 'To do' | 'Go to'
type SwatchName = 'navy' | 'teal' | 'green' | 'amber' | 'berry' | 'ink' | 'blue' | 'purple' | 'coral' | 'mist'
const GROUPS: Group[] = ['Create', 'To do', 'Go to']

type Action = {
  key: string
  group: Group
  label: string
  hint: string
  icon: string
  to: string
  /** the permission it needs: can(area, action, page) */
  area?: string
  action: string
  page?: string
  /** its launcher colour, a SWATCH key */
  color: SwatchName
  /** pinned to the tiles until the user customises it */
  pinByDefault?: boolean
}

// one list for the whole app: adding an action is one line
const ACTIONS: Action[] = [
  // Create
  { key: 'new-invoice', group: 'Create', color: 'navy', label: 'New invoice', hint: 'Bill a customer', icon: 'file-text', to: '/invoices', area: 'receivables', action: 'create', page: 'invoices', pinByDefault: true },
  { key: 'record-receipt', group: 'Create', color: 'green', label: 'Record receipt', hint: 'Money received from a customer', icon: 'banknote', to: '/receipts', area: 'receivables', action: 'create', page: 'receipts', pinByDefault: true },
  { key: 'new-bill', group: 'Create', color: 'amber', label: 'New bill', hint: 'Capture a supplier bill', icon: 'file-check', to: '/bills', area: 'payables', action: 'create', page: 'bills', pinByDefault: true },
  { key: 'pay-supplier', group: 'Create', color: 'teal', label: 'Pay supplier', hint: 'Pay approved bills', icon: 'send', to: '/supplier-payments', area: 'payables', action: 'create', page: 'supplier-payments', pinByDefault: true },
  { key: 'journal-entry', group: 'Create', color: 'purple', label: 'Journal entry', hint: 'Record a manual journal', icon: 'notebook-pen', to: '/journal-entries', area: 'accounting', action: 'create', page: 'journal-entries', pinByDefault: true },
  // To do (a red count shows when something is waiting)
  { key: 'overdue-invoices', group: 'To do', color: 'coral', label: 'Overdue invoices', hint: 'Customers past their due date', icon: 'triangle-alert', to: '/invoices', area: 'receivables', action: 'view', page: 'invoices', pinByDefault: true },
  { key: 'approve-bills', group: 'To do', color: 'berry', label: 'Approve bills', hint: 'Supplier bills waiting for approval', icon: 'square-check', to: '/bills', area: 'payables', action: 'approve', page: 'bills', pinByDefault: true },
  { key: 'post-journals', group: 'To do', color: 'ink', label: 'Post journals', hint: 'Draft journals not yet posted', icon: 'pen-line', to: '/journal-entries', area: 'accounting', action: 'approve', page: 'journal-entries', pinByDefault: true },
  { key: 'reconcile', group: 'To do', color: 'blue', label: 'Reconcile bank', hint: 'Match statement lines to the books', icon: 'arrow-left-right', to: '/reconciliation', area: 'cash-bank', action: 'view', page: 'reconciliation', pinByDefault: true },
  // Go to
  { key: 'reports', group: 'Go to', color: 'amber', label: 'Reports', hint: 'Profit & loss, balance sheet and more', icon: 'file-chart-column', to: '/reports', area: 'reports', action: 'view', pinByDefault: true },
  { key: 'customers', group: 'Go to', color: 'navy', label: 'Customers', hint: 'Who buys from you and what they owe', icon: 'users', to: '/customers', area: 'receivables', action: 'view', page: 'customers', pinByDefault: true },
  { key: 'suppliers', group: 'Go to', color: 'teal', label: 'Suppliers', hint: 'Who you buy from and what you owe', icon: 'building-2', to: '/suppliers', area: 'payables', action: 'view', page: 'suppliers', pinByDefault: true },
  { key: 'bank-accounts', group: 'Go to', color: 'green', label: 'Bank accounts', hint: 'Bank and mobile money balances', icon: 'landmark', to: '/bank-accounts', area: 'cash-bank', action: 'view', page: 'bank-accounts' },
  { key: 'accounts', group: 'Go to', color: 'mist', label: 'Chart of accounts', hint: 'The general ledger accounts', icon: 'list-ordered', to: '/chart-of-accounts', area: 'accounting', action: 'view', page: 'chart-of-accounts' },
  { key: 'gl', group: 'Go to', color: 'blue', label: 'Ledger transactions', hint: 'Every posted entry in the ledger', icon: 'book', to: '/gl-transactions', area: 'accounting', action: 'view', page: 'gl-transactions' },
  { key: 'trial-balance', group: 'Go to', color: 'purple', label: 'Trial balance', hint: 'Check that the books balance', icon: 'scale', to: '/trial-balance', area: 'accounting', action: 'view', page: 'trial-balance' },
  { key: 'users', group: 'Go to', color: 'navy', label: 'Users', hint: 'Staff accounts and access', icon: 'circle-user-round', to: '/users', area: 'administration', action: 'view', page: 'users' },
  { key: 'roles', group: 'Go to', color: 'berry', label: 'Roles & permissions', hint: 'What each role may see and do', icon: 'key-round', to: '/roles', area: 'administration', action: 'view', page: 'roles' },
  { key: 'company', group: 'Go to', color: 'mist', label: 'Company profile', hint: 'Your organisation details', icon: 'building-2', to: '/company-profile', area: 'administration', action: 'view', page: 'company-profile' },
  { key: 'subscription', group: 'Go to', color: 'teal', label: 'Subscription', hint: 'Your plan and what it includes', icon: 'credit-card', to: '/subscription', area: 'administration', action: 'view', page: 'subscription' },
  { key: 'security', group: 'Go to', color: 'ink', label: 'Security settings', hint: 'Passwords, sessions and two-factor', icon: 'lock-keyhole', to: '/security', area: 'administration', action: 'view', page: 'security' },
  { key: 'notifications', group: 'Go to', color: 'coral', label: 'Notifications', hint: 'Messages sent to customers and staff', icon: 'bell', to: '/notifications', action: 'view' },
  { key: 'theme', group: 'Go to', color: 'purple', label: 'Theme settings', hint: 'Colours, sidebar and header style', icon: 'palette', to: '/theme-settings', area: 'administration', action: 'view', page: 'theme-settings' },
  { key: 'audit', group: 'Go to', color: 'mist', label: 'Audit log', hint: 'Who did what, and when', icon: 'history', to: '/audit', area: 'administration', action: 'view', page: 'audit' },
]

/** The pinned area holds this many tiles (six lines of two next to the calendar). */
const MAX_PINNED = 12

// Each action has its own colour, kept soft: a pale tinted square with a muted icon in that colour
// (bg = the tint, ink = the icon), so a card full of actions stays calm.
type Swatch = { bg: string; ink: string }
const SWATCH: Record<SwatchName, Swatch> = {
  navy: { bg: '#eef1f8', ink: '#3b4f86' },
  teal: { bg: '#ecf5f5', ink: '#3d7a7c' },
  green: { bg: '#eef6ef', ink: '#4a8a4e' },
  amber: { bg: '#fbf4e8', ink: '#a87525' },
  berry: { bg: '#f8eef2', ink: '#9a4467' },
  ink: { bg: '#f1f2f4', ink: '#454b55' },
  blue: { bg: '#edf3fc', ink: '#3f6db8' },
  purple: { bg: '#f2effa', ink: '#6a58a8' },
  coral: { bg: '#fbf0ee', ink: '#b5594b' },
  mist: { bg: '#f3f4f6', ink: '#5b6472' },
}

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

// #endregion

// #region Remembered in this browser (storage can be unavailable, e.g. private mode)

const FOLD_KEY = 'finerp.dashboard.quickActionsFolded'
const pinsKey = (userId: number | undefined) => `finerp.dashboard.quickActionPins.${userId ?? 'guest'}`

function readFolded() {
  try {
    return window.localStorage.getItem(FOLD_KEY) === '1'
  } catch {
    return false
  }
}
function saveFolded(folded: boolean) {
  try {
    window.localStorage.setItem(FOLD_KEY, folded ? '1' : '0')
  } catch {
    // not remembered; it simply opens next time
  }
}
function readPins(key: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}
function savePins(key: string, pins: string[] | null) {
  try {
    if (pins === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify(pins))
  } catch {
    // not remembered; the defaults come back next time
  }
}

// #endregion

// #region Counts

/** SAMPLE: how many items wait behind each "To do" action (real counts come with the finance APIs). */
const TODO_COUNTS: Record<string, number> = {
  'overdue-invoices': SAMPLE_OVERDUE_INVOICES.length,
  'approve-bills': SAMPLE_BILLS_TO_APPROVE.length,
  'post-journals': SAMPLE_DRAFT_JOURNALS.length,
}

/** The small red number on a tile; hidden at zero. */
function Count({ n }: { n: number }) {
  if (n === 0) return null
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-semibold leading-none text-white">
      {n > 99 ? '99+' : n}
    </span>
  )
}

/** The red count for an action, or nothing. */
const countFor = (key: string) => (TODO_COUNTS[key] ? <Count n={TODO_COUNTS[key]} /> : null)

// #endregion

// #region Pieces

/**
 * The rounded-square icon: a soft tint of the action's colour with a muted icon and a thin border in the
 * app's theme colour (it follows Theme Settings), lifting slightly on hover.
 */
function IconSquare({ icon, color }: { icon: string; color: SwatchName }) {
  const sw = SWATCH[color]
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[color-mix(in_srgb,var(--app-brand)_45%,white)] transition-transform group-hover:-translate-y-px"
      style={{ backgroundColor: sw.bg, color: sw.ink }}
    >
      <AppIcon name={icon} size={15} strokeWidth={1.75} />
    </span>
  )
}

const TILE =
  'group flex min-w-0 items-center gap-2 rounded-md border border-slate-100 bg-white px-2.5 py-2 no-underline transition-colors hover:border-[color-mix(in_srgb,var(--app-brand)_35%,#e5e7eb)] hover:bg-[color-mix(in_srgb,var(--app-brand)_4%,white)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'

/** One pinned tile: icon, name and red count on one line (the hint shows on hover). */
function Tile({ a }: { a: Action }) {
  return (
    <Link to={a.to} title={a.hint} className={TILE}>
      <IconSquare icon={a.icon} color={a.color} />
      <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-slate-800 group-hover:text-brand">{a.label}</span>
      {countFor(a.key)}
    </Link>
  )
}

// #endregion

// #region Component

/** The quick actions card (className lets the dashboard place it, e.g. one-third wide, next to the calendar). */
export function QuickActions({ className = '' }: { className?: string }) {
  const { can } = useRoles()
  const { user } = useAuth()
  const storeKey = pinsKey(user?.id)

  const [folded, setFolded] = useState(readFolded)
  const [savedPins, setSavedPins] = useState<string[] | null>(() => readPins(storeKey))
  // the "More actions" panel: always starts closed, so the dashboard stays compact by default
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const [customizing, setCustomizing] = useState(false)

  // only the actions this role may do
  const allowed = ACTIONS.filter((a) => can(a.area, a.action, a.page))
  if (allowed.length === 0) return null

  const byKey = new Map(allowed.map((a) => [a.key, a]))
  // the user's pins (dropping any they can no longer see), or the defaults
  const pins = (savedPins ?? allowed.filter((a) => a.pinByDefault).map((a) => a.key))
    .filter((k) => byKey.has(k))
    .slice(0, MAX_PINNED)
  const pinned = pins.map((k) => byKey.get(k)).filter((a): a is Action => a !== undefined)
  const others = allowed.length - pinned.length

  const setPins = (next: string[] | null) => {
    savePins(storeKey, next)
    setSavedPins(next)
  }
  const togglePin = (key: string) =>
    setPins(pins.includes(key) ? pins.filter((k) => k !== key) : pins.length < MAX_PINNED ? [...pins, key] : pins)
  const move = (index: number, by: -1 | 1) => {
    const next = [...pins]
    const target = index + by
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setPins(next)
  }

  const toggleFold = () => {
    saveFolded(!folded)
    setFolded(!folded)
    setExpanded(false)
  }
  const toggleExpanded = () => {
    setExpanded(!expanded)
    setSearch('')
  }

  const term = search.trim().toLowerCase()
  const matches = (a: Action) => !term || `${a.label} ${a.hint} ${a.group}`.toLowerCase().includes(term)
  const anyMatch = allowed.some(matches)

  return (
    // folded: just the title bar. Open: on wide screens (next to the calendar) it takes the calendar's height without changing it
    // (h-0 + min-h-full = "my content does not size the row"), so folding never resizes the calendar.
    // "More actions" open: it grows to show the full list.
    <section
      aria-label="Quick actions"
      className={`${CARD} flex flex-col px-3 py-2.5 ${
        folded ? 'self-start' : expanded ? '' : 'xl:h-0 xl:min-h-full'
      } ${className}`}
    >
      {/* title bar: the label, then "More actions" (a link-style button, not a tile) and the fold button */}
      <div className={`flex items-center justify-between ${folded ? '' : 'mb-2'}`}>
        <Text size="xs" fw={600} className="uppercase tracking-[0.06em] text-slate-700">
          Quick actions
        </Text>
        <div className="flex items-center gap-1">
          {others > 0 && !folded && (
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<AppIcon name={expanded ? 'minus' : 'plus'} size={13} strokeWidth={2} />}
              rightSection={
                expanded ? undefined : (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--app-brand)_12%,white)] px-1 text-[10px] font-semibold leading-none">
                    {others}
                  </span>
                )
              }
              onClick={toggleExpanded}
              aria-expanded={expanded}
              aria-controls="quick-actions-more"
            >
              {expanded ? 'Fewer actions' : 'More actions'}
            </Button>
          )}
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            aria-label={folded ? 'Show quick actions' : 'Hide quick actions'}
            aria-expanded={!folded}
            onClick={toggleFold}
          >
            <AppIcon name={folded ? 'plus' : 'minus'} size={14} strokeWidth={1.5} />
          </ActionIcon>
        </div>
      </div>

      {!folded && (
        // a grid that grows to fill the card: 2 per line on phones, 3 on tablets, 4 on small desktops (full width),
        // 2 in the narrow card beside the calendar on wide screens
        <div
          className={`grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-2 ${
            expanded ? '' : 'min-h-0 flex-1 auto-rows-fr overflow-y-auto'
          }`}
        >
          {pinned.map((a) => (
            <Tile key={a.key} a={a} />
          ))}
        </div>
      )}

      {/* "More actions": opens below the tiles, pushing the page down; groups sit side by side */}
      {!folded && expanded && (
        <div id="quick-actions-more" className="mt-3 border-t border-slate-100 pt-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <TextInput
              size="xs"
              className="w-full"
              placeholder="Search actions…"
              leftSection={<AppIcon name="search" size={13} />}
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              autoFocus
            />
            <div className="flex items-center gap-2">
              <Text size="xs" c="dimmed">
                ★ pins to the tiles above ({pins.length}/{MAX_PINNED})
              </Text>
              <Button size="compact-xs" variant="subtle" onClick={() => setCustomizing(true)}>
                Customize
              </Button>
            </div>
          </div>

          <div className="grid gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-1">
            {GROUPS.map((g) => {
              const list = allowed.filter((a) => a.group === g && matches(a))
              if (list.length === 0) return null
              return (
                <div key={g} className="min-w-0">
                  <Text className="pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                    {g} <span className="font-normal normal-case tracking-normal">({list.length})</span>
                  </Text>
                  {/* the long "Go to" list flows into two columns on wide screens */}
                  <div>
                    {list.map((a) => {
                      const isPinned = pins.includes(a.key)
                      const full = !isPinned && pins.length >= MAX_PINNED
                      return (
                        <div key={a.key} className="group flex break-inside-avoid items-center gap-1 rounded-md pr-1 hover:bg-slate-50">
                          <Link
                            to={a.to}
                            title={a.hint}
                            onClick={() => setExpanded(false)}
                            className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 no-underline"
                          >
                            <IconSquare icon={a.icon} color={a.color} />
                            <span className="min-w-0 flex-1 truncate text-[13px] text-slate-700 group-hover:text-brand">
                              {a.label}
                            </span>
                            {countFor(a.key)}
                          </Link>
                          <Tooltip
                            label={isPinned ? 'Unpin from the tiles' : full ? `Only ${MAX_PINNED} can be pinned` : 'Pin to the tiles'}
                            withArrow
                            openDelay={300}
                          >
                            <ActionIcon
                              size="sm"
                              variant="subtle"
                              color={isPinned ? 'yellow' : 'gray'}
                              aria-label={isPinned ? `Unpin ${a.label}` : `Pin ${a.label}`}
                              aria-pressed={isPinned}
                              disabled={full}
                              onClick={() => togglePin(a.key)}
                            >
                              <AppIcon
                                name="star"
                                size={14}
                                strokeWidth={1.75}
                                className={isPinned ? 'fill-amber-400 text-amber-400' : ''}
                              />
                            </ActionIcon>
                          </Tooltip>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {!anyMatch && (
            <Text size="xs" c="dimmed" className="py-4 text-center">
              No actions match “{search}”.
            </Text>
          )}
        </div>
      )}

      {/* Customize: reorder or remove the pinned actions, or go back to the defaults */}
      <Modal opened={customizing} onClose={() => setCustomizing(false)} title="Pinned quick actions" centered size="sm">
        <Text size="xs" c="dimmed" mb="sm">
          These show on your dashboard, in this order ({pins.length} of {MAX_PINNED}). Pin more with ★ under “More actions”.
        </Text>
        <div className="space-y-1.5">
          {pinned.map((a, i) => (
            <div key={a.key} className="flex items-center gap-2 rounded-md border border-slate-100 px-2 py-1.5">
              <Text size="xs" c="dimmed" w={14}>
                {i + 1}.
              </Text>
              <IconSquare icon={a.icon} color={a.color} />
              <Text size="sm" className="min-w-0 flex-1 truncate">
                {a.label}
              </Text>
              <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Move ${a.label} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <AppIcon name="arrow-up" size={13} />
              </ActionIcon>
              <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Move ${a.label} down`} disabled={i === pinned.length - 1} onClick={() => move(i, 1)}>
                <AppIcon name="arrow-down" size={13} />
              </ActionIcon>
              <ActionIcon size="sm" variant="subtle" color="red" aria-label={`Unpin ${a.label}`} onClick={() => togglePin(a.key)}>
                <AppIcon name="x" size={13} />
              </ActionIcon>
            </div>
          ))}
          {pinned.length === 0 && (
            <Text size="sm" c="dimmed" className="py-3 text-center">
              Nothing pinned. Open “More actions” and use ★ to pin actions.
            </Text>
          )}
        </div>
        <div className="mt-4 flex justify-between">
          <Button size="xs" variant="subtle" color="gray" onClick={() => setPins(null)}>
            Reset to defaults
          </Button>
          <Button size="xs" onClick={() => setCustomizing(false)}>
            Done
          </Button>
        </div>
      </Modal>
    </section>
  )
}

// #endregion
