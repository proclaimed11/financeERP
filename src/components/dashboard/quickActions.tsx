/**
 * ==========================================================================================
 *  QUICK ACTIONS: the dashboard's one-click finance shortcuts (new invoice, pay supplier...)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ACTIONS}: every shortcut, each with the permission it needs
 *   2. {@link QuickActions}: keeps the ones the role may use and shows the pinned ones as tiles (up to 8) on the
 *      dashboard; for a role that may not view the dashboard it shows {@link WorkHome} instead ("standalone")
 *   3. {@link WorkHome}: "Your work today" ({@link WorkCard}: counts of what is waiting), then every action grouped by area
 *   4. {@link countFor}: a red count on "To do" shortcuts when something is waiting
 *   5. "More actions" opens all of them; "Customize" reorders the pins (remembered in this browser)
 *   6. {@link NewMenu}: the dashboard's "+ New" button (beside the page title), the "Create" actions in a menu
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ActionIcon, Button, Menu, Modal, Text, TextInput, Tooltip } from '@mantine/core'
import { AppIcon } from '../appIcon'
import { useRoles } from '../../pages/company/administration/roles/rolesContext'
import { useAuth } from '../../auth/authContext'
import { SAMPLE_BILLS_TO_APPROVE, SAMPLE_DRAFT_JOURNALS, SAMPLE_OVERDUE_INVOICES } from '../../pages/company/financeSample'

// #region Actions

// The dashboard's "Quick actions", built to scale to many actions:
// - the card always shows at most MAX_PINNED tiles (four lines of two), so it never grows taller on its own
// - the "Create" actions are also in the dashboard's "+ New" menu (NewMenu), beside the page title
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
  { key: 'pay-supplier', group: 'Create', color: 'teal', label: 'Pay supplier', hint: 'Pay approved bills', icon: 'send', to: '/supplier-payments', area: 'payables', action: 'create', page: 'supplier-payments' },
  { key: 'journal-entry', group: 'Create', color: 'purple', label: 'Journal entry', hint: 'Record a manual journal', icon: 'notebook-pen', to: '/journal-entries', area: 'accounting', action: 'create', page: 'journal-entries', pinByDefault: true },
  // To do (a red count shows when something is waiting)
  { key: 'overdue-invoices', group: 'To do', color: 'coral', label: 'Overdue invoices', hint: 'Customers past their due date', icon: 'triangle-alert', to: '/invoices', area: 'receivables', action: 'view', page: 'invoices', pinByDefault: true },
  { key: 'approve-bills', group: 'To do', color: 'berry', label: 'Approve bills', hint: 'Supplier bills waiting for approval', icon: 'square-check', to: '/bills', area: 'payables', action: 'approve', page: 'bills', pinByDefault: true },
  { key: 'post-journals', group: 'To do', color: 'ink', label: 'Post journals', hint: 'Draft journals not yet posted', icon: 'pen-line', to: '/journal-entries', area: 'accounting', action: 'approve', page: 'journal-entries', pinByDefault: true },
  { key: 'reconcile', group: 'To do', color: 'blue', label: 'Reconcile bank', hint: 'Match statement lines to the books', icon: 'arrow-left-right', to: '/reconciliation', area: 'cash-bank', action: 'view', page: 'reconciliation', pinByDefault: true },
  // Go to
  { key: 'reports', group: 'Go to', color: 'amber', label: 'Reports', hint: 'Profit & loss, balance sheet and more', icon: 'file-chart-column', to: '/reports', area: 'reports', action: 'view' },
  { key: 'customers', group: 'Go to', color: 'navy', label: 'Customers', hint: 'Who buys from you and what they owe', icon: 'users', to: '/customers', area: 'receivables', action: 'view', page: 'customers' },
  { key: 'suppliers', group: 'Go to', color: 'teal', label: 'Suppliers', hint: 'Who you buy from and what you owe', icon: 'building-2', to: '/suppliers', area: 'payables', action: 'view', page: 'suppliers' },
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

/** The pinned area holds this many tiles (four lines of two), so the whole card fits on a laptop screen. */
const MAX_PINNED = 8

/** Each action's bright colour: it fills the icon square and lightly tints the tile around it. */
const SWATCH: Record<SwatchName, string> = {
  navy: '#3f6ad8',
  teal: '#30b1a8',
  green: '#3ac47d',
  amber: '#f7b924',
  berry: '#d92550',
  ink: '#444054',
  blue: '#16aaff',
  purple: '#794c8a',
  coral: '#f65e3c',
  mist: '#6c757d',
}

/** A tint of a colour: the given share of the colour, the rest white (e.g. 8 = a very light wash). */
const tint = (color: string, share: number) => `color-mix(in srgb, ${color} ${share}%, white)`

const CARD = 'rounded-md bg-white shadow-card'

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

/** The rounded-square icon: filled with the action's bright colour (lighter at the top left), white icon; larger on
 * the full-width card. */
function IconSquare({ icon, color, large = false }: { icon: string; color: SwatchName; large?: boolean }) {
  const c = SWATCH[color]
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center text-white shadow-[0_2px_6px_rgba(15,23,42,0.15)] transition-transform group-hover:-translate-y-px ${
        large ? 'h-12 w-12 rounded-[10px]' : 'h-7 w-7 rounded-[7px]'
      }`}
      style={{ background: `linear-gradient(135deg, ${tint(c, 70)} 0%, ${c} 100%)` }}
    >
      <AppIcon name={icon} size={large ? 22 : 15} strokeWidth={1.75} />
    </span>
  )
}

/** A pinned tile's shape (white with a faint grey border, see Tile). On hover it rises 2px with a soft shadow. */
const TILE =
  'group relative flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-md border px-2 py-2.5 text-center no-underline transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-[0_6px_16px_rgba(15,23,42,0.09)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'

/**
 * One pinned tile, plain white with a faint grey border: the coloured icon on top, the name centred below it,
 * and the red count in the top-right corner (the hint shows on hover).
 */
function Tile({ a, large = false }: { a: Action; large?: boolean }) {
  const count = countFor(a.key)
  return (
    <Link to={a.to} title={a.hint} className={`${TILE} border-slate-100 bg-white ${large ? '!gap-2.5 !px-4 !py-7' : ''}`}>
      <IconSquare icon={a.icon} color={a.color} large={large} />
      <span
        className={`w-full truncate font-medium text-slate-800 group-hover:text-brand ${large ? 'text-[14px]' : 'text-[12.5px]'}`}
      >
        {a.label}
      </span>
      {/* the large tile has room for its short hint */}
      {large && <span className="line-clamp-2 w-full text-xs text-slate-500">{a.hint}</span>}
      {count && <span className="absolute right-1.5 top-1.5">{count}</span>}
    </Link>
  )
}

// #endregion

// #region Home without the dashboard

/** The area headings, in the order they show, with an icon each (actions with no area go under "Other"). */
const AREAS: { key: string; name: string; icon: string }[] = [
  { key: 'receivables', name: 'Receivables', icon: 'hand-coins' },
  { key: 'payables', name: 'Payables', icon: 'file-check' },
  { key: 'accounting', name: 'General Ledger', icon: 'book' },
  { key: 'cash-bank', name: 'Cash & Bank', icon: 'landmark' },
  { key: 'reports', name: 'Reports', icon: 'file-chart-column' },
  { key: 'administration', name: 'Administration', icon: 'settings' },
  { key: '', name: 'Other', icon: 'tag' },
]

/** One "Your work today" card: the count, what is waiting, and a click to the list. */
function WorkCard({ a, n }: { a: Action; n: number }) {
  return (
    <Link
      to={a.to}
      className={`${CARD} group flex items-center gap-3 p-4 no-underline transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[0_4px_12px_rgba(15,23,42,0.08)]`}
    >
      <IconSquare icon={a.icon} color={a.color} large />
      <span className="min-w-0 flex-1">
        <span className="block text-2xl font-bold leading-tight tabular-nums text-slate-800">{n}</span>
        <span className="block truncate text-[13px] font-medium text-slate-700 group-hover:text-brand">{a.label}</span>
        <span className="block truncate text-xs text-slate-500">{a.hint}</span>
      </span>
      <AppIcon name="chevron-right" size={16} className="shrink-0 text-slate-400 group-hover:text-brand" />
    </Link>
  )
}

/**
 * The page for a role without Dashboard -> View: "Your work today" (what is waiting, with counts) on top, then every
 * action the role may use, grouped by area (Receivables, Payables...), so each group reads like an aisle in a shop.
 */
function WorkHome({ allowed }: { allowed: Action[] }) {
  // the "To do" items with something waiting go in the strip; everything else goes in the area groups
  const waiting = allowed.filter((a) => a.group === 'To do' && (TODO_COUNTS[a.key] ?? 0) > 0)
  const hasTodo = allowed.some((a) => a.group === 'To do')
  const rest = allowed.filter((a) => !waiting.includes(a))
  const groups = AREAS.map((area) => ({ ...area, list: rest.filter((a) => (a.area ?? '') === area.key) })).filter(
    (g) => g.list.length > 0,
  )

  return (
    <div className="space-y-5">
      {/* 1. what is waiting (no heading: the page subtitle already says "Here are the things you can do"); only when the role has "To do" actions */}
      {hasTodo && (
        <section aria-label="Your work today">
          {waiting.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {waiting.map((a) => (
                <WorkCard key={a.key} a={a} n={TODO_COUNTS[a.key]} />
              ))}
            </div>
          ) : (
            <div className={`${CARD} flex items-center gap-2 p-4 text-sm text-slate-600`}>
              <AppIcon name="circle-check" size={18} className="text-green-600" />
              You're all caught up. Nothing is waiting for you.
            </div>
          )}
        </section>
      )}

      {/* 2. everything else the role may do, one card per area */}
      {groups.map((g) => (
        <section key={g.key || 'other'} aria-label={g.name} className={`${CARD} p-4`}>
          <div className="mb-3 flex items-center gap-2">
            <AppIcon name={g.icon} size={15} className="text-slate-500" />
            <Text size="xs" fw={600} className="uppercase tracking-[0.06em] text-slate-700">
              {g.name}
            </Text>
            <span className="text-xs text-slate-400">({g.list.length})</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {g.list.map((a) => (
              <Tile key={a.key} a={a} large />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

// #endregion

// #region Component

/**
 * The quick actions card (className lets the dashboard place it, e.g. one-third wide, next to the calendar).
 * standalone: the work page for a role without the dashboard ({@link WorkHome}); fillColumn: fills the height left in a column (under the
 * stat widgets); fallback: shown instead when the role may use no action.
 */
export function QuickActions({
  className = '',
  standalone = false,
  fillColumn = false,
  fallback = null,
}: {
  className?: string
  standalone?: boolean
  fillColumn?: boolean
  fallback?: ReactNode
}) {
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
  if (allowed.length === 0) return <>{fallback}</>
  // without the dashboard: the work page (what is waiting, then every action grouped by area)
  if (standalone) return <WorkHome allowed={allowed} />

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
        folded ? 'self-start' : expanded ? '' : fillColumn ? 'xl:min-h-0 xl:flex-1 xl:basis-0' : 'xl:h-0 xl:min-h-full'
      } ${className}`}
    >
      {/* title bar: the label, then "More actions" (a link-style button, not a tile) and the fold button */}
      <div className={`flex items-center justify-between ${folded ? '' : 'mb-2'}`}>
        <Text size="xs" fw={600} className="uppercase tracking-[0.06em] text-slate-700">
          Quick Actions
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
        // the tiles grow taller to fill the whole card (auto-rows-fr: every line the same height), so there is no empty
        // space at the bottom: 2 per line on phones, 3 on tablets, 4 on small desktops (full width), 2 in the narrow
        // card beside the calendar on wide screens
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

          <div className={`grid gap-x-6 gap-y-3 md:grid-cols-2 xl:grid-cols-1`}>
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

// #region "+ New" menu (dashboard title)

/**
 * The dashboard's "+ New" button: a short menu of the "Create" actions the role may do (New invoice, New bill...),
 * beside the page title. Hidden when the role may create nothing.
 */
export function NewMenu() {
  const { can } = useRoles()
  const creates = ACTIONS.filter((a) => a.group === 'Create' && can(a.area, a.action, a.page))
  if (creates.length === 0) return null
  return (
    <Menu position="bottom-end" shadow="lg" width={260} withArrow>
      <Menu.Target>
        {/* size xs with the default plus icon: the same as the pages' own buttons (e.g. "New role") */}
        <Button size="xs" leftSection={<AppIcon name="plus" />}>
          New
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Create</Menu.Label>
        {creates.map((a) => (
          <Menu.Item key={a.key} component={Link} to={a.to} leftSection={<IconSquare icon={a.icon} color={a.color} />}>
            <span className="block text-[13px] font-medium text-slate-800">{a.label}</span>
            <span className="block text-[11px] text-slate-500">{a.hint}</span>
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
}

// #endregion
