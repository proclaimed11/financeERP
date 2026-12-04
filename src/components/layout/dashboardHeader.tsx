/**
 * ==========================================================================================
 *  DASHBOARD HEADER: the top bar (logo, search, company name, bell) and page title
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link DashboardHeader}: draws the top bar and the page title / breadcrumbs
 *   2. {@link KycReviewAlert}: pinned bell alert while applicants wait for a KYC decision
 *   3. {@link CompanyName}: the signed-in user's company and its plan, just before the bell;
 *      click for the details card (real data)
 *   4. the account menu (name, role, Profile, Logout) is at the bottom of the sidebar (sidebar.tsx)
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
import { EVENT, SAMPLE_NOTIFICATIONS } from '../../pages/company/administration/notifications/notificationsData'
import { useRoles } from '../../pages/company/administration/roles/rolesContext'
import { useApplicants, usePendingKycSince } from '../../api/applicants'
import { useAwaitingApprovals } from '../../api/loanApplications'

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

/**
 * The signed-in user's company and its plan, just before the bell. Click for the details card.
 * Real data: GET /api/v1/companies/profile and /api/v1/subscriptions/current (each hidden when not allowed).
 */
function CompanyName() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isCompanyUser = !!user && !user.isPlatformAdmin
  const { data: company } = useMyCompany(isCompanyUser)
  const { data: plan } = useCurrentSubscription(isCompanyUser)
  if (!company) return null

  const status = plan ? planStatusOf(plan) : null
  const planName = plan ? (PLAN_LABEL[plan.subscriptionName] ?? plan.subscriptionName) : null
  const individual = company.businessType === 'INDIVIDUAL'
  const price = plan?.monthlyCost ? `${formatTzs(plan.monthlyCost)} / month` : 'Free'

  return (
    <>
    <Menu position="bottom-end" shadow="lg" width={290} offset={8} withinPortal>
      <Menu.Target>
        {/* two lines, no box: the name, the plan below it, then a thin divider before the bell */}
        <UnstyledButton
          type="button"
          aria-label={`Company: ${company.companyBusinessName}`}
          title={company.companyBusinessName}
          className="mr-3 hidden max-w-64 items-center gap-2 rounded-[var(--mantine-radius-md)] px-2 py-1 text-right transition-colors hover:bg-slate-900/[0.04] md:flex"
        >
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold leading-4 text-slate-800">
              {company.companyBusinessName}
            </span>
            {planName && (
              <span className="block truncate text-[11px] leading-4 text-slate-500">
                {planName} plan{status && status.label !== 'Active' ? ` · ${status.label}` : ''}
              </span>
            )}
          </span>
          <AppIcon name="chevron-down" size={13} className="shrink-0 text-slate-400" />
        </UnstyledButton>
      </Menu.Target>

      <Menu.Dropdown className="!p-0">
        {/* the company */}
        <div className="border-b border-slate-100 px-4 pb-3 pt-3.5">
          <Text size="sm" fw={600} className="text-slate-800">
            {company.companyBusinessName}
          </Text>
          <Text size="xs" c="dimmed" mt={2}>
            {company.companyId} · {individual ? 'Individual' : 'Company'}
          </Text>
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

        <div className="border-t border-slate-100 p-1.5">
          <Menu.Item leftSection={<AppIcon name="building-2" />} onClick={() => navigate('/company-profile')}>
            Company profile
          </Menu.Item>
        </div>
      </Menu.Dropdown>
    </Menu>
    <span aria-hidden="true" className="mr-2 hidden h-6 w-px bg-slate-200 md:block" />
    </>
  )
}

// a pinned alert at the top of the bell list while applicants wait for a KYC decision, from GET /api/applicants.
// Its own component so the request only runs for roles that can open the KYC Review page.
function KycReviewAlert({ onOpen }: { onOpen: () => void }) {
  const { data = [] } = useApplicants()
  const pending = data.filter((a) => a.status === 'PENDING_KYC')
  // when each one joined the queue (code verified), the registration day until the history has loaded
  const since = usePendingKycSince(pending.map((a) => a.id))
  const count = pending.length
  if (count === 0) return null

  // the latest arrival, shown at the top right like the other items' dates
  const latest = pending.map((a) => since[a.id] ?? a.registered).filter(Boolean).sort().pop()

  return (
    <div className="border-b border-slate-100 p-1.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
          <AppIcon name="contact-round" size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Text size="xs" fw={600} className="text-slate-800">
                KYC review
              </Text>
              <Badge size="xs" variant="filled" color="red" radius="xl">
                {count > 99 ? '99+' : count}
              </Badge>
            </div>
            {latest && (
              <Text size="xs" className="shrink-0 text-slate-400">
                {dayjs(latest).format('MMM D')}
              </Text>
            )}
          </div>
          <Text size="xs" className="mt-1 leading-relaxed text-slate-600">
            {count === 1 ? '1 applicant is' : `${count} applicants are`} waiting for a KYC decision.
          </Text>
        </div>
      </button>
    </div>
  )
}

// a pinned alert at the top of the bell list while applications wait at a level the signed-in user's role decides
// (the Approvals page's "Needs my decision"). Its own component so the requests only run for roles that can open Approvals.
function ApprovalsAlert({ role, onOpen }: { role: string; onOpen: () => void }) {
  const { rows } = useAwaitingApprovals()
  const mine = rows.filter((r) => r.requiredRole.trim() === role.trim())
  const count = mine.length
  if (count === 0) return null

  // the latest arrival, shown at the top right like the other items' dates
  const latest = mine.map((r) => r.since).filter(Boolean).sort().pop()

  return (
    <div className="border-b border-slate-100 p-1.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
          <AppIcon name="square-check" size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Text size="xs" fw={600} className="text-slate-800">
                Approvals
              </Text>
              <Badge size="xs" variant="filled" color="red" radius="xl">
                {count > 99 ? '99+' : count}
              </Badge>
            </div>
            {latest && (
              <Text size="xs" className="shrink-0 text-slate-400">
                {dayjs(latest).format('MMM D')}
              </Text>
            )}
          </div>
          <Text size="xs" className="mt-1 leading-relaxed text-slate-600">
            {count === 1 ? '1 loan application is' : `${count} loan applications are`} waiting for your decision.
          </Text>
        </div>
      </button>
    </div>
  )
}

export type Crumb = { label: string; to?: string }

export type DashboardHeaderProps = {
  title: string | string[]
  subtitle?: ReactNode
  breadcrumbs?: Crumb[]
  actions?: ReactNode
  collapsed: boolean
  onMenuClick: () => void
  onNavigate: (key: string) => void
  sidebar: ReactNode
  overlap?: boolean
  /** the signed-in user (its role picks the approvals alert; the account menu is in the sidebar) */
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
  user,
  children,
}: DashboardHeaderProps) {
  const parts = Array.isArray(title) ? title : [title]
  const { headerStyle } = useAppTheme()
  const navigate = useNavigate()
  // key is 'default' when this page is the first one opened in the tab, so there is nothing to go back to
  const location = useLocation()
  const { can } = useRoles()
  const canReviewKyc = can('applicants', 'view', 'kyc-review')
  const canOpenApprovals = can('loans', 'view', 'approvals')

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
        headerStyle === 'texture'
          ? 'texture-header-skin'
          : headerStyle === 'dots'
            ? 'dots-header-skin'
            : 'botanical-header-skin'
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

              {canReviewKyc && <KycReviewAlert onOpen={() => navigate('/kyc-review')} />}
              {canOpenApprovals && user.role && (
                <ApprovalsAlert role={user.role} onOpen={() => navigate('/loan-approvals')} />
              )}

              {latest.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <AppIcon name="bell" size={18} />
                  </span>
                  <Text size="sm" fw={500} className="text-slate-700">Youâ€™re all caught up</Text>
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

      <div className="flex min-h-0 flex-1">
        {sidebar}
        <div className="flex min-w-0 flex-1 flex-col overflow-auto">
          <div className="relative z-10 flex shrink-0 items-start justify-between gap-4 px-4 pb-11 pt-0">
            <div className="flex min-w-0 items-start gap-3">
              {/* back to the previous page; hidden on Home, and Home is the fallback when the page was opened directly */}
              {location.pathname !== '/' && (
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  className="-ml-1 shrink-0"
                  aria-label="Go back"
                  title="Go back"
                  onClick={() => (location.key === 'default' ? navigate('/') : navigate(-1))}
                >
                  <AppIcon name="chevron-left" size={18} strokeWidth={1.25} />
                </ActionIcon>
              )}
              <div className="min-w-0">
              <Text size="md" c="dark.7" className="leading-none">
                {parts.map((part, i) => (
                  <span key={`${part}-${i}`}>
                    {i > 0 && <span className="mx-1.5 text-slate-400">/</span>}
                    <span className={i === parts.length - 1 ? 'font-semibold text-slate-800' : 'text-slate-600'}>
                      {part}
                    </span>
                  </span>
                ))}
              </Text>

              {subtitle && (
                // the page subtitle: 13px (was xs, 12px)
                <Text size="13px" c="dimmed" mt={6} className="truncate">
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
            <main className={`relative z-10 px-4 pb-4 ${overlap ? '-mt-8' : 'mt-4'}`}>
              {children}
            </main>
          </div>
        </div>
      </div>
    </div>
  )
}