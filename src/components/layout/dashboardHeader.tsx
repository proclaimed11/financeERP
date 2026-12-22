/**
 * ==========================================================================================
 *  DASHBOARD HEADER: the top bar (logo, search, company name, bell) and page title
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link DashboardHeader}: draws the top bar and the page title / breadcrumbs
 *   2. {@link financeAlerts}: pinned bell alerts (overdue invoices, bills to approve, unposted journals)
 *   3. {@link CompanyName}: the signed-in user's company and its plan, just before the bell; a second line
 *      under it shows where the user works (their branch, or Head Branch) in the theme colour; click for the details card (real data)
 *   4. {@link BranchSwitch}: in that card, a Head Branch user steps into a branch (after the {@link SwitchBranchDialog} pop-up) or back ({@link branchScope});
 *      while inside one, {@link BranchScopeBanner} shows on every page, and says when the system does not support it yet
 *   4. the account menu (name, role, My Account, Logout) is at the bottom of the sidebar (sidebar.tsx)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ActionIcon, Badge, Button, Menu, Text, UnstyledButton } from '@mantine/core'
import { useAuth } from '../../auth/authContext'
import { useMyCompany } from '../../api/companies'
import { PLAN_LABEL, planStatusOf, useCurrentSubscription } from '../../api/subscriptions'
import { formatTzs } from '../../utils/format'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { BrandLogo } from '../brandLogo'
import { AppIcon } from '../appIcon'
import { NavSearch } from './navSearch'
import { useAppTheme } from '../../theme/themeContext'
import { HEAD_OFFICE, useBranches } from '../../api/branches'
import { branchScope, branchSwitchAsk, useBranchScope, useBranchScopeActive } from '../../api/branchScope'
import { SwitchBranchDialog } from './switchBranchDialog'
import { EVENT, SAMPLE_NOTIFICATIONS } from '../../pages/company/administration/notifications/notificationsData'
import { useRoles } from '../../pages/company/administration/roles/rolesContext'
import {
  SAMPLE_BILLS_TO_APPROVE,
  SAMPLE_DRAFT_JOURNALS,
  SAMPLE_OVERDUE_INVOICES,
} from '../../pages/company/financeSample'

/** One label + value row in the company card. */
function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="xs" fw={500} className="text-right text-slate-800">
        {children}
      </Text>
    </div>
  )
}

/** The plan pill's colours for each status colour (full class names, so Tailwind can find them). */
const PLAN_PILL: Record<'green' | 'yellow' | 'red', string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
}

/**
 * The signed-in user's company and its plan, just before the bell. Click for the details card.
 * Real data: GET /api/v1/companies/profile and /api/v1/subscriptions/current (each hidden when not allowed).
 * A user who may not open the company profile still sees the company name (from /auth/me), without the card.
 */
function CompanyName() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isCompanyUser = !!user && !user.isPlatformAdmin
  const scope = useBranchScope()
  const { data: company } = useMyCompany(isCompanyUser)
  const { data: plan } = useCurrentSubscription(isCompanyUser)
  if (!company) {
    return isCompanyUser && user.companyName ? (
      <span
        title={user.companyName}
        className="mr-3 hidden max-w-[22rem] truncate px-2 text-[13px] font-semibold leading-5 text-slate-800 md:block"
      >
        {user.companyName}
        {(scope?.name ?? user.branchName) && (
          <span className="block truncate text-[11px] font-medium leading-4 text-brand">{scope?.name ?? user.branchName}</span>
        )}
      </span>
    ) : null
  }

  const status = plan ? planStatusOf(plan) : null
  const planName = plan ? (PLAN_LABEL[plan.subscriptionName] ?? plan.subscriptionName) : null
  const individual = company.businessType === 'INDIVIDUAL'
  // where the user works: their branch, or head office (an Individual account has no branches, so nothing)
  const place = individual ? null : (scope?.name ?? user?.branchName ?? HEAD_OFFICE)
  // a Head Branch user of a Company may step into a branch
  const canSwitch = !individual && !user?.branchId
  const price = plan?.monthlyCost ? `${formatTzs(plan.monthlyCost)} / month` : 'Free'

  return (
    <>
    <Menu position="bottom-end" shadow="lg" width={290} offset={8} withinPortal>
      <Menu.Target>
        {/* one line, no box: the name, the plan pill beside it, then a thin divider before the bell; being one line
            it sits in the middle of the bar, level with the search box */}
        <UnstyledButton
          type="button"
          aria-label={`Company: ${company.companyBusinessName}`}
          title={company.companyBusinessName}
          className="mr-3 hidden max-w-[22rem] items-center gap-2 rounded-[var(--mantine-radius-md)] px-2 py-1 transition-colors hover:bg-slate-900/[0.04] md:flex"
        >
          {/* a branch user sees their branch on a small second line under the company name */}
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[13px] font-semibold leading-5 text-slate-800">{company.companyBusinessName}</span>
            {place && <span className="truncate text-[11px] font-medium leading-4 text-brand">{place}</span>}
          </span>
          {/* the plan as a small pill, tinted by its status (green active, amber pending / unpaid, red rejected) */}
          {planName && (
            <span
              className={`ml-1.5 inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[10px] font-semibold leading-4 ring-1 ring-inset ${
                PLAN_PILL[status?.color ?? 'green']
              }`}
            >
              {planName} plan{status && status.label !== 'Active' ? ` · ${status.label}` : ''}
            </span>
          )}
          <AppIcon name="chevron-down" size={13} className="shrink-0 text-slate-400" />
        </UnstyledButton>
      </Menu.Target>

      <Menu.Dropdown className="!p-0">
        {/* the company, with a button to its profile on the right */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 pb-3 pt-3.5">
          <div className="min-w-0">
            <Text size="sm" fw={600} className="text-slate-800">
              {company.companyBusinessName}
            </Text>
            <Text size="xs" c="dimmed" mt={2}>
              {company.companyId} · {individual ? 'Individual' : 'Company'}
            </Text>
            {place && (
              <Text size="xs" fw={500} mt={2} className="text-brand">
                {user?.branchName || scope ? `Branch: ${place}` : place}
              </Text>
            )}
          </div>
          <Button size="compact-xs" className="shrink-0" onClick={() => navigate('/company-profile')}>
            Profile
          </Button>
        </div>

        {/* its plan */}
        <div className="px-4 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.06em]">
              Subscription
            </Text>
            {status && (
              <Badge size="xs" radius="sm" variant="light" color={status.color}>
                {status.label}
              </Badge>
            )}
          </div>
          {plan ? (
            <>
              <InfoRow label="Plan">{planName}</InfoRow>
              <InfoRow label="Price">{price}</InfoRow>
              <InfoRow label="Payment">{plan.paymentStatus === 'PAID' ? 'Paid' : 'Unpaid'}</InfoRow>
              <InfoRow label="Users allowed">
                {individual ? 'Only you' : (plan.companyUsersAccount ?? '—')}
              </InfoRow>
            </>
          ) : (
            <Text size="xs" c="dimmed">
              Your role cannot see the plan details.
            </Text>
          )}
        </div>

        {canSwitch && <BranchSwitch />}

      </Menu.Dropdown>
    </Menu>
    <span aria-hidden="true" className="mr-2 hidden h-6 w-px bg-slate-200 md:block" />
    </>
  )
}

// #region Branch switching

/** The card's "Switch branches account" list for a Head Branch user: Head Branch (all branches) or one branch. */
function BranchSwitch() {
  const navigate = useNavigate()
  const scope = useBranchScope()
  const { data: branches = [] } = useBranches()
  if (branches.length === 0 && !scope) return null

  /** A branch: asks first (SwitchBranchDialog). Back to Head Branch: at once, then Finance Overview opens. */
  const pick = (choice: { id: string; name: string } | null) => {
    if (choice) {
      if (choice.id !== scope?.id) branchSwitchAsk.ask(choice)
      return
    }
    branchScope.leave()
    navigate('/')
  }

  return (
    <div className="border-t border-slate-100 p-1.5">
      {/* one icon for the whole list, beside its heading; the branches themselves have none */}
      <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-1.5 text-slate-500">
        <AppIcon name="arrow-left-right" size={12} />
        <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.06em]">
          Switch branches account
        </Text>
      </div>
      <Menu.Item
        rightSection={!scope ? <AppIcon name="check" size={14} className="text-brand" /> : undefined}
        onClick={() => pick(null)}
      >
        {HEAD_OFFICE} (all branches)
      </Menu.Item>
      {[...branches]
        .sort((a, b) => a.branchId.localeCompare(b.branchId))
        .map((b) => (
          <Menu.Item
            key={b.branchId}
            rightSection={scope?.id === b.branchId ? <AppIcon name="check" size={14} className="text-brand" /> : undefined}
            onClick={() => pick({ id: b.branchId, name: b.branchName })}
          >
            {b.branchName}
          </Menu.Item>
        ))}
    </div>
  )
}

/** The bar on every page while a Head Branch user works inside a branch, with the way back. */
function BranchScopeBanner() {
  const scope = useBranchScope()
  const { checking, active } = useBranchScopeActive(scope)
  if (!scope) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/20 bg-brand-subtle px-4 py-2 text-[13px] text-slate-700">
      <span className="flex items-center gap-2">
        <AppIcon name="map-pin" size={14} className="text-brand" />
        <span>
          You are working in <b className="text-brand">{scope.name}</b>.
          {!checking && !active && (
            <span className="text-slate-500">
              {' '}
              Branch switching is ready here but not switched on in the system yet, so you still see all branches.
            </span>
          )}
        </span>
      </span>
      <Button size="compact-xs" variant="white" onClick={() => branchScope.leave()}>
        Back to {HEAD_OFFICE}
      </Button>
    </div>
  )
}

// #endregion

/** One pinned finance alert at the top of the bell list (sample data until the finance APIs exist). */
type FinanceAlert = { key: string; icon: string; title: string; count: number; text: string; latest?: string; to: string }

/** The finance alerts a role may see; an alert with nothing waiting is left out. */
function financeAlerts(can: (area?: string | null, action?: string, page?: string) => boolean): FinanceAlert[] {
  const inv = SAMPLE_OVERDUE_INVOICES
  const bills = SAMPLE_BILLS_TO_APPROVE
  const journals = SAMPLE_DRAFT_JOURNALS
  const list: (FinanceAlert | false)[] = [
    can('receivables', 'view', 'invoices') && {
      key: 'invoices', icon: 'triangle-alert', title: 'Overdue invoices', count: inv.length, to: '/invoices',
      text: `${inv.length === 1 ? '1 customer invoice is' : `${inv.length} customer invoices are`} past the due date.`,
      latest: inv.map((i) => i.dueDate).sort().pop(),
    },
    can('payables', 'approve', 'bills') && {
      key: 'bills', icon: 'file-check', title: 'Bills to approve', count: bills.length, to: '/bills',
      text: `${bills.length === 1 ? '1 supplier bill is' : `${bills.length} supplier bills are`} waiting for your approval.`,
      latest: bills.map((b) => b.since).sort().pop(),
    },
    can('accounting', 'approve', 'journal-entries') && {
      key: 'journals', icon: 'notebook-pen', title: 'Unposted journals', count: journals.length, to: '/journal-entries',
      text: `${journals.length === 1 ? '1 journal entry is' : `${journals.length} journal entries are`} saved as a draft and not posted.`,
      latest: journals.map((j) => j.created).sort().pop(),
    },
  ]
  return list.filter((x): x is FinanceAlert => !!x && x.count > 0)
}

/** A pinned alert row: icon, title with a red count, the latest date and one line of text. */
function FinanceAlertRow({ alert, onOpen }: { alert: FinanceAlert; onOpen: () => void }) {
  return (
    <div className="border-b border-slate-100 p-1.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
          <AppIcon name={alert.icon} size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Text size="xs" fw={600} className="text-slate-800">
                {alert.title}
              </Text>
              <Badge size="xs" variant="filled" color="red" radius="xl">
                {alert.count > 99 ? '99+' : alert.count}
              </Badge>
            </div>
            {alert.latest && (
              <Text size="xs" className="shrink-0 text-slate-400">
                {dayjs(alert.latest).format('MMM D')}
              </Text>
            )}
          </div>
          <Text size="xs" className="mt-1 leading-relaxed text-slate-600">
            {alert.text}
          </Text>
        </div>
      </button>
    </div>
  )
}

export type Crumb = { label: string; to?: string }

export type DashboardHeaderProps = {
  /** the page name; a list draws "Parent / Page"; any element (e.g. a greeting with a coloured name) also works */
  title: ReactNode | string[]
  subtitle?: ReactNode
  breadcrumbs?: Crumb[]
  actions?: ReactNode
  collapsed: boolean
  onMenuClick: () => void
  onNavigate: (key: string) => void
  sidebar: ReactNode
  overlap?: boolean
  /** the signed-in user (kept for the layout; the account menu is in the sidebar) */
  user: { name: string; role: string }
  children: ReactNode
}

const ICON_BTN = 'text-slate-700 hover:bg-emerald-950/5'

export function DashboardHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
  collapsed,
  onMenuClick,
  onNavigate,
  sidebar,
  overlap = true,
  children,
}: DashboardHeaderProps) {
  const parts = Array.isArray(title) ? title : [title]
  const { headerStyle } = useAppTheme()
  const navigate = useNavigate()
  // key is 'default' when this page is the first one opened in the tab, so there is nothing to go back to
  const location = useLocation()
  const { can } = useRoles()
  // the landing page: Company Overview or Branch Overview for whoever has one, Finance Overview for everyone else
  const home = can('administration', 'view', 'company-overview')
    ? '/company-overview'
    : can('administration', 'view', 'branch-overview')
      ? '/branch-overview'
      : '/'
  const alerts = financeAlerts(can)

  // the same sample data as the Notifications page, newest first
  const unread = SAMPLE_NOTIFICATIONS.filter((n) => n.status === 'SENT').sort((a, b) =>
    b.sentAt.localeCompare(a.sentAt),
  )
  const latest = unread.slice(0, 5)

  // The search sits in the centre of the header. When the breadcrumb is long enough to reach it,
  // the search leaves the centre and sits after the breadcrumb, shrinking (down to 9rem) so the breadcrumb fits.
  const headerRef = useRef<HTMLElement>(null)
  const crumbsRef = useRef<HTMLOListElement>(null)
  const [crowded, setCrowded] = useState(false)
  useLayoutEffect(() => {
    const header = headerRef.current
    const list = crumbsRef.current
    if (!header || !list) {
      setCrowded(false)
      return
    }
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      // the breadcrumb's full width, as if nothing were cut off
      const previous = list.style.width
      list.style.width = 'max-content'
      const natural = list.offsetWidth
      list.style.width = previous
      const box = header.getBoundingClientRect()
      const centredSearchLeft = box.left + box.width / 2 - 7.5 * rem // the 15rem box, centred
      setCrowded(list.getBoundingClientRect().left + natural + 1.5 * rem > centredSearchLeft)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    // the breadcrumb also moves while the sidebar opens or collapses (its width animates)
    if (list.parentElement) observer.observe(list.parentElement)
    return () => observer.disconnect()
  }, [breadcrumbs, collapsed])

  return (
    <div
      className={`${
        headerStyle === 'dots' ? 'dots-header-skin' : 'botanical-header-skin'
      } flex h-screen flex-col bg-white`}
    >
      {/* fades the bottom of the patterned band into the white page */}
      <div aria-hidden="true" className="header-band-fade" />
      <header ref={headerRef} className="relative z-30 flex h-12 shrink-0 items-center text-slate-700">
        <div
          className={`relative flex shrink-0 items-center px-3 transition-[width] duration-200 lg:justify-start lg:px-4 ${
            collapsed ? 'lg:w-14 lg:justify-center lg:px-0' : 'lg:w-[13.25rem]'
          }`}
        >
          <BrandLogo
            size={26}
            className={`transition-opacity ${collapsed ? 'lg:pointer-events-none lg:opacity-0' : ''}`}
          />
          <ActionIcon
            variant="subtle"
            size="lg"
            className={`absolute right-0 top-1/2 hidden -translate-y-1/2 ${ICON_BTN} lg:flex`}
            aria-label="Toggle sidebar"
            onClick={onMenuClick}
          >
            <AppIcon name="menu" />
          </ActionIcon>
        </div>

        <ActionIcon
          variant="subtle"
          size="md"
          className={`${ICON_BTN} lg:hidden`}
          aria-label="Toggle sidebar"
          onClick={onMenuClick}
        >
          <AppIcon name="menu" />
        </ActionIcon>

        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav
            aria-label="Breadcrumb"
            // takes its own width first; only gets cut off once the search has shrunk as far as it can
            className="min-w-0 flex-[1_1_auto] overflow-hidden px-2"
          >
            <ol ref={crumbsRef} className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs">
              {breadcrumbs.map((crumb, i) => {
                const isLast = i === breadcrumbs.length - 1
                return (
                  <li
                    key={`${crumb.label}-${i}`}
                    className={`flex min-w-0 items-center gap-1.5 ${
                      isLast ? 'flex-1' : 'shrink-0'
                    }`}
                  >
                    {i > 0 && (
                      <AppIcon name="chevron-right" className="shrink-0 text-slate-400" size={14} />
                    )}
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="inline-flex min-w-0 items-center text-slate-600 no-underline transition-colors hover:text-slate-900"
                      >
                        {/* home icon in the theme colour with a thinner line (was the text grey, stroke 2) */}
                        {i === 0 && (
                          <AppIcon name="home" className="mr-1 block shrink-0 text-[var(--app-brand)]" size={14} strokeWidth={1.5} />
                        )}
                        <span className="truncate">{crumb.label}</span>
                      </Link>
                    ) : (
                      <span
                        aria-current={isLast ? 'page' : undefined}
                        className={`min-w-0 truncate ${
                          isLast ? 'flex-1 font-medium text-slate-800' : 'text-slate-700'
                        }`}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          </nav>
        )}

        {/* wide screens: centred in the header; when the breadcrumb reaches it, it follows the breadcrumb and
            shrinks first (flex-shrink 100) down to 9rem. Narrow screens: just the search icon on the right. */}
        <div
          className={`ml-auto flex min-w-0 shrink-0 items-center ${
            crowded
              ? 'xl:ml-4 xl:min-w-[9rem] xl:flex-[0_100_15rem]'
              : 'xl:absolute xl:left-1/2 xl:ml-0 xl:-translate-x-1/2'
          }`}
        >
          <NavSearch onNavigate={onNavigate} fluid={crowded} />
        </div>

        <div className="relative z-10 ml-auto flex shrink-0 items-center gap-0.5 px-1.5 sm:gap-1 sm:px-3">
          <CompanyName />

          <Menu position="bottom-end" shadow="lg" width={340} withArrow>
            <Menu.Target>
              <UnstyledButton
                type="button"
                className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-slate-700 transition-colors hover:bg-emerald-950/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                aria-label="Notifications, 99+ unread"
              >
                <span className="relative inline-flex h-6 w-6 items-center justify-center">
                  <AppIcon name="bell" size={18} />
                  <Badge
                    size="xs"
                    color="red"
                    variant="filled"
                    radius="xl"
                    className="absolute -right-2 -top-1 z-10 min-w-7 border-2 border-white px-1 text-[9px] leading-none"
                  >
                    99+
                  </Badge>
                </span>
              </UnstyledButton>
            </Menu.Target>

            <Menu.Dropdown className="max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-xl">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                    <AppIcon name="bell" size={17} />
                  </span>
                  <div className="min-w-0">
                    <Text size="sm" fw={600} className="text-slate-800">
                      Notifications
                    </Text>
                    <Text size="xs" className="text-slate-500">
                      You have 99+ unread notifications
                    </Text>
                  </div>
                </div>
                <Badge size="sm" variant="light" color="red" radius="xl">
                  99+
                </Badge>
              </div>

              {alerts.map((a) => (
                <FinanceAlertRow key={a.key} alert={a} onOpen={() => navigate(a.to)} />
              ))}

              {latest.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <AppIcon name="bell" size={18} />
                  </span>
                  <Text size="sm" fw={500} className="text-slate-700">You're all caught up</Text>
                  <Text size="xs" className="mt-1 text-slate-500">New notifications will appear here.</Text>
                </div>
              ) : (
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto p-1.5">
                  {latest.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => navigate(`/notifications?view=${n.id}`)}
                      className="flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
                    >
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                        <AppIcon name={EVENT[n.eventType].icon} size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Text size="xs" fw={600} className="text-slate-800">
                            {EVENT[n.eventType].label}
                          </Text>
                          <Text size="xs" className="shrink-0 text-slate-400">
                            {dayjs(n.sentAt).format('MMM D')}
                          </Text>
                        </div>
                        <Text size="xs" className="mt-1 line-clamp-2 leading-relaxed text-slate-600">
                          {n.message}
                        </Text>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 px-4 py-2 text-center">
                <Button component={Link} to="/notifications" size="compact-xs" variant="subtle">
                  View all notifications
                </Button>
              </div>
            </Menu.Dropdown>
          </Menu>
        </div>
      </header>
      {/* a Head Branch user working inside a branch: full width, under the top bar */}
      <div className="relative z-20">
        <BranchScopeBanner />
        {/* "Switch to <branch>?": one pop-up for every switch button in the app */}
        <SwitchBranchDialog />
      </div>

      <div className="flex min-h-0 flex-1">
        {sidebar}
        <div className="flex min-w-0 flex-1 flex-col overflow-auto">
          {/* pt-5 / pb-[34px]: the page title (left) and its buttons (right) sit lower, closer to the content, on every page */}
          <div className="relative z-10 flex shrink-0 items-start justify-between gap-4 px-4 pb-[34px] pt-5">
            <div className="flex min-w-0 items-start gap-3">
              {/* back to the previous page; hidden on the landing page, which is also the fallback when the page was opened directly */}
              {location.pathname !== home && (
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  className="-ml-1 shrink-0"
                  aria-label="Go back"
                  title="Go back"
                  onClick={() => (location.key === 'default' ? navigate(home) : navigate(-1))}
                >
                  <AppIcon name="chevron-left" size={18} strokeWidth={1.25} />
                </ActionIcon>
              )}
              {/* min-h: always as tall as a title plus a subtitle line (20 + 4 + 22 px), so the content starts
                  at the same height on every page, with or without a subtitle (the dashboard has one) */}
              <div className="min-h-[46px] min-w-0">
              {/* 20px title; relative -top-[5px]: drawn 5px higher so it grows upwards, keeping the same gap to the
                  subtitle without moving the subtitle or the content below */}
              <Text size="20px" c="dark.7" className="relative -top-[5px] leading-none">
                {parts.map((part, i) => (
                  <span key={i}>
                    {i > 0 && <span className="mx-1.5 text-slate-400">/</span>}
                    <span className={i === parts.length - 1 ? 'font-medium text-slate-800' : 'text-slate-600'}>
                      {part}
                    </span>
                  </span>
                ))}
              </Text>

              {subtitle && (
                // the page subtitle: 14.5px on a fixed 22px line, 4px under the title, drawn 7px higher (2px closer to
                // the title than the title's own 5px lift); relative, so nothing else on the header moves
                <Text size="14.5px" c="dimmed" mt={4} className="relative -top-[7px] truncate leading-[22px]">
                  {subtitle}
                </Text>
              )}
              </div>
            </div>

            {actions && (
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {actions}
              </div>
            )}
          </div>

          <div className="flex-1 bg-white">
            <main className={`relative z-10 px-4 pb-4 ${overlap ? '-mt-10' : 'mt-2'}`}>
              {children}
            </main>
          </div>
        </div>
      </div>
    </div>
  )
}