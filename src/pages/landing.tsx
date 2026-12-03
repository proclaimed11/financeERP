import { Link } from 'react-router-dom'
import { Button, Text } from '@mantine/core'
import { AppIcon } from '../components/appIcon'
import { BrandLogo } from '../components/brandLogo'
import logoMark from '../assets/erplogo-mark.png'

// the public front page at "/" for signed-out visitors: what the app is, and a door to each sign-in form

const features = [
  { icon: 'users', title: 'Applicants & KYC', text: 'Onboard borrowers and review their documents in one place.' },
  { icon: 'hand-coins', title: 'Loans', text: 'From application and approval to contract and disbursement.' },
  { icon: 'credit-card', title: 'Repayments', text: 'Record payments and manage penalties and grace periods.' },
  { icon: 'calculator', title: 'Accounting & Reports', text: 'A general ledger and reports that stay in step with every loan.' },
]

const doors = [
  {
    icon: 'building-2',
    title: 'New company',
    text: 'Register your business and create the first admin account.',
    to: '/register',
    action: 'Register your company',
  },
  {
    icon: 'user-round-plus',
    title: 'Invited by your team',
    text: 'Use the code from your invitation email to set your password.',
    to: '/accept-invitation',
    action: 'Activate your account',
  },
  {
    icon: 'lock-keyhole',
    title: 'Locked out',
    text: 'Too many wrong passwords? Unlock your account with an email code.',
    to: '/account-locked',
    action: 'Unlock your account',
  },
]

export function Landing() {
  return (
    <div className="min-h-screen bg-content-background">
      {/* top bar */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <BrandLogo size={30} />
          <div className="flex items-center gap-2">
            <Button component={Link} to="/register" variant="subtle" size="xs" visibleFrom="sm">
              Register
            </Button>
            <Button component={Link} to="/login" size="xs">
              Sign in
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* hero */}
        <section className="py-14 text-center sm:py-20">
          <img src={logoMark} alt="" className="mx-auto mb-6 h-20 w-20 object-contain sm:h-24 sm:w-24" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600">
            <AppIcon name="shield" size={12} />
            Secure lending and finance management
          </span>
          <h1 className="mx-auto mt-5 max-w-2xl text-3xl font-bold leading-tight text-gray-900 sm:text-4xl">
            Run your lending business from one place
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-gray-600 sm:text-base">
            Finance ERP brings applicants, loans, repayments, collections and accounting together, so your team
            always works from the same numbers.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button component={Link} to="/register" size="md" leftSection={<AppIcon name="building-2" />}>
              Register your company
            </Button>
            <Button component={Link} to="/login" size="md" variant="default">
              Sign in
            </Button>
          </div>
        </section>

        {/* ways in */}
        <section className="pb-14">
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" ta="center" mb="md">
            Get started
          </Text>
          <div className="grid gap-4 sm:grid-cols-3">
            {doors.map((d) => (
              <Link
                key={d.to}
                to={d.to}
                className="group flex flex-col rounded-xl border border-gray-200 bg-white p-5 no-underline shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-dark">
                  <AppIcon name={d.icon} size={20} strokeWidth={1.75} />
                </div>
                <Text fw={600} size="sm" mt="md" c="dark">
                  {d.title}
                </Text>
                <Text size="xs" c="dimmed" mt={4} className="flex-1">
                  {d.text}
                </Text>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-brand-dark">
                  {d.action}
                  <AppIcon name="chevron-right" size={12} />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* what it covers */}
        <section className="border-t border-gray-200 py-14">
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" ta="center" mb="md">
            What's inside
          </Text>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="flex gap-3">
                <div className="mt-0.5 shrink-0 text-brand-dark">
                  <AppIcon name={f.icon} size={18} strokeWidth={1.75} />
                </div>
                <div>
                  <Text fw={600} size="sm">
                    {f.title}
                  </Text>
                  <Text size="xs" c="dimmed" mt={2}>
                    {f.text}
                  </Text>
                </div>
              </div>
            ))}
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
