/**
 * ==========================================================================================
 *  LANDING PAGE: the public front page at "/" for signed-out visitors
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Landing}: a see-through top bar with Register (outline button) / Sign in
 *   2. Hero: soft coloured glow behind the logo, the headline (key words in a brand gradient) and two buttons
 *   3. {@link doors}: the three ways in (register, activate an invitation, unlock), each with its own colour
 *   4. {@link features}: what the app covers, each with a coloured icon tile
 *   5. A brand-coloured "ready to start" band, then the footer
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Link } from 'react-router-dom'
import { Button, Text } from '@mantine/core'
import { AppIcon } from '../components/appIcon'
import { BrandLogo } from '../components/brandLogo'
import logoMark from '../assets/erplogo-mark.png'

// #region Content

/** The accent colours: icon tile background, icon / link colour, and the top line shown on hover. */
const ACCENT = {
  brand: { tile: 'bg-brand-subtle text-brand-dark', text: 'text-brand-dark', line: 'bg-brand' },
  indigo: { tile: 'bg-indigo-50 text-indigo-600', text: 'text-indigo-600', line: 'bg-indigo-500' },
  amber: { tile: 'bg-amber-50 text-amber-600', text: 'text-amber-600', line: 'bg-amber-500' },
  rose: { tile: 'bg-rose-50 text-rose-600', text: 'text-rose-600', line: 'bg-rose-500' },
  sky: { tile: 'bg-sky-50 text-sky-600', text: 'text-sky-600', line: 'bg-sky-500' },
  violet: { tile: 'bg-violet-50 text-violet-600', text: 'text-violet-600', line: 'bg-violet-500' },
} as const

/** What the app covers: the same areas as the sidebar. */
const features = [
  { icon: 'notebook-pen', accent: 'brand', title: 'Accounting', text: 'Chart of accounts, journal entries, the general ledger and the trial balance.' },
  { icon: 'file-text', accent: 'indigo', title: 'Receivables', text: 'Customers, invoices and receipts, and who still owes you money.' },
  { icon: 'file-check', accent: 'amber', title: 'Payables', text: 'Suppliers, bills to approve and supplier payments, all on time.' },
  { icon: 'landmark', accent: 'sky', title: 'Cash & Bank', text: 'Every bank account in one view, reconciled with your statements.' },
  { icon: 'file-chart-column', accent: 'rose', title: 'Reports', text: 'Profit and loss, cash flow and more, always from the same numbers.' },
  { icon: 'key-round', accent: 'violet', title: 'Team & approvals', text: 'Roles, permissions and approval steps, so everyone sees only their part.' },
] as const

/** The three ways in for someone without a password yet (or locked out). */
const doors = [
  {
    icon: 'building-2',
    accent: 'brand',
    title: 'New company',
    text: 'Register your business and create the first admin account.',
    to: '/register',
    action: 'Register your company',
  },
  {
    icon: 'user-round-plus',
    accent: 'indigo',
    title: 'Invited by your team',
    text: 'Use the code from your invitation email to set your password.',
    to: '/accept-invitation',
    action: 'Activate your account',
  },
  {
    icon: 'lock-keyhole',
    accent: 'amber',
    title: 'Locked out',
    text: 'Too many wrong passwords? Unlock your account with an email code.',
    to: '/account-locked',
    action: 'Unlock your account',
  },
] as const

/** The brand gradient, used for the headline's key words and the closing band. */
const BRAND_GRADIENT =
  'linear-gradient(120deg, var(--app-brand) 0%, color-mix(in srgb, var(--app-brand) 55%, #6366f1) 100%)'

// #endregion

// #region Page

/** The public front page. */
export function Landing() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-content-background">
      {/* top bar: see-through, stays at the top while scrolling */}
      <header className="sticky top-0 z-20 border-b border-white/60 bg-white/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <BrandLogo size={30} />
          <div className="flex items-center gap-2">
            <Button component={Link} to="/register" variant="outline" size="xs" visibleFrom="sm">
              Register
            </Button>
            <Button component={Link} to="/login" size="xs">
              Sign in
            </Button>
          </div>
        </div>
      </header>

      {/* hero: coloured glows and a faint dot grid behind the text */}
      <section className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
          <div
            className="absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
            style={{ background: 'radial-gradient(closest-side, var(--app-brand), transparent)' }}
          />
          <div className="absolute -left-24 top-40 h-72 w-72 rounded-full bg-indigo-300/30 blur-3xl" />
          <div className="absolute -right-24 top-24 h-72 w-72 rounded-full bg-amber-200/40 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage: 'radial-gradient(rgba(15,23,42,0.12) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
              maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
            }}
          />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-white/80 shadow-lg ring-1 ring-black/5 backdrop-blur sm:h-28 sm:w-28">
            <img src={logoMark} alt="" className="h-16 w-16 object-contain sm:h-20 sm:w-20" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-subtle px-3 py-1 text-xs font-medium text-brand-dark ring-1 ring-brand/20">
            <AppIcon name="shield" size={12} />
            Secure finance management for growing businesses
          </span>
          <h1 className="mx-auto mt-5 max-w-2xl text-3xl font-bold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            Run your company's finances from{' '}
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: BRAND_GRADIENT }}>
              one place
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-gray-600 sm:text-base">
            Finance ERP brings accounting, invoices, bills, banking and reports together, so your team always
            works from the same numbers.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              component={Link}
              to="/register"
              size="md"
              leftSection={<AppIcon name="building-2" />}
              className="shadow-md shadow-brand/30"
            >
              Register your company
            </Button>
            <Button component={Link} to="/login" size="md" variant="default">
              Sign in
            </Button>
          </div>
        </div>
      </section>

      <main className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* ways in */}
        <section className="pb-16">
          <Text size="xs" fw={700} tt="uppercase" ta="center" mb="md" className="tracking-wider text-brand-dark">
            Get started
          </Text>
          <div className="grid gap-4 sm:grid-cols-3">
            {doors.map((d) => {
              const a = ACCENT[d.accent]
              return (
                <Link
                  key={d.to}
                  to={d.to}
                  className="group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white p-5 no-underline shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                >
                  {/* a coloured line slides in along the top on hover */}
                  <span className={`absolute inset-x-0 top-0 h-1 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100 ${a.line}`} />
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${a.tile}`}>
                    <AppIcon name={d.icon} size={20} strokeWidth={1.75} />
                  </div>
                  <Text fw={600} size="sm" mt="md" c="dark">
                    {d.title}
                  </Text>
                  <Text size="xs" c="dimmed" mt={4} className="flex-1">
                    {d.text}
                  </Text>
                  <span className={`mt-4 inline-flex items-center gap-1 text-xs font-semibold ${a.text}`}>
                    {d.action}
                    <AppIcon name="chevron-right" size={12} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>

        {/* what it covers */}
        <section className="py-14">
          <Text size="xs" fw={700} tt="uppercase" ta="center" mb="lg" className="tracking-wider text-brand-dark">
            What's inside
          </Text>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const a = ACCENT[f.accent]
              return (
                <div key={f.title} className="rounded-xl bg-white/70 p-4 ring-1 ring-gray-200/70">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${a.tile}`}>
                    <AppIcon name={f.icon} size={18} strokeWidth={1.75} />
                  </div>
                  <Text fw={600} size="sm" mt="sm">
                    {f.title}
                  </Text>
                  <Text size="xs" c="dimmed" mt={2}>
                    {f.text}
                  </Text>
                </div>
              )
            })}
          </div>
        </section>

        {/* closing band in the brand colour */}
        <section className="pb-16">
          <div
            className="relative overflow-hidden rounded-2xl px-6 py-10 text-center text-white shadow-lg sm:px-10"
            style={{ backgroundImage: BRAND_GRADIENT }}
          >
            <div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
            <div aria-hidden className="absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-white/10" />
            <h2 className="relative text-xl font-bold sm:text-2xl">Ready to get started?</h2>
            <p className="relative mx-auto mt-2 max-w-md text-sm text-white/85">
              Register your company in a few minutes and invite your team.
            </p>
            <div className="relative mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button component={Link} to="/register" size="md" variant="white" leftSection={<AppIcon name="building-2" />}>
                Register your company
              </Button>
              <Button
                component={Link}
                to="/login"
                size="md"
                variant="outline"
                color="white"
                className="border-white/60 hover:bg-white/10"
              >
                Sign in
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-gray-500 sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} Finance ERP</span>
          <div className="flex gap-4">
            <Link to="/login" className="text-gray-500 no-underline hover:text-brand-dark">
              Sign in
            </Link>
            <Link to="/forgot-password" className="text-gray-500 no-underline hover:text-brand-dark">
              Forgot password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

// #endregion
