/**
 * ==========================================================================================
 *  MY ACCOUNT: the signed-in user's own page: their details, two-factor sign-in, session and password
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link MyAccountPage}: shows the profile card and the account details (managed by an admin)
 *   2. Two-factor sign-in: the switch opens {@link TwoFactorDialog} (emailed code to turn on, password to turn off)
 *   3. Your session: how long a session lasts, and "Sign out everywhere" (every device, after a confirmation)
 *   4. Password: "Change password" opens {@link ChangePasswordDialog}
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../components/appIcon'
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Modal, Switch, Text } from '@mantine/core'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { useAuth } from '../../auth/authContext'
import { initials } from '../company/applicants/applicantsData'
import { useSecuritySettings } from '../../api/security'
import { ChangePasswordDialog } from './changePasswordDialog'
import { TwoFactorDialog } from './twoFactorDialog'

// #region Pieces

/** The white card look. */
const CARD = 'rounded-md bg-white shadow-card'

/** The banner at the top of the page. */
type Notice = { text: string; color: 'green' | 'blue' | 'red' } | null

/** One label / value line. */

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-right font-medium text-gray-800">{value}</span>
    </div>
  )
}

/** A card's title. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Text size="sm" fw={600} mb={4}>
      {children}
    </Text>
  )
}

// #endregion

// #region Page

/** The My Account page. */
export function MyAccountPage() {
const { logout, logoutAll, user } = useAuth()
const account = {
  name: user?.name ?? '',
  username: user?.username ?? '',
  email: user?.email || 'Not available',
  phone: user?.phone || 'Not available',
  role: user?.role ?? 'No role',
}

const { data: security } = useSecuritySettings()
const IDLE_MINUTES = security?.idleTimeoutMinutes ?? 30
const ABSOLUTE_HOURS = security?.absoluteTimeoutHours ?? 12

  // the two-factor dialog (turn on or off)
  const [twoFactorOpen, setTwoFactorOpen] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  // whether this account signs in with an emailed code: known from the last sign-in, updated by the dialog
  const twoFactor = user?.twoFactor ?? false
  const [changingPassword, setChangingPassword] = useState(false)
  // "Sign out everywhere": the confirmation, the call in progress, and why it failed
  const [confirmAll, setConfirmAll] = useState(false)
  const [signingOutAll, setSigningOutAll] = useState(false)
  const [allError, setAllError] = useState<string | null>(null)

  /** Ends every session on the server; on success this browser is signed out too (and lands on sign-in). */
  const signOutEverywhere = async () => {
    setSigningOutAll(true)
    setAllError(null)
    try {
      await logoutAll()
    } catch (err) {
      setAllError(err instanceof Error ? err.message : 'Could not sign out of every device. Please try again.')
      setSigningOutAll(false)
    }
  }

  // success banners fade away on their own
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 9000)
    return () => clearTimeout(t)
  }, [notice])

  return (
    <DashboardLayout
      title="My Account"
      subtitle="Your profile and sign-in protection"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'My Account' }]}
      actions={
        <Button size="xs" color="red" variant="light" leftSection={<AppIcon name="log-out" />} onClick={logout}>
          Sign out
        </Button>
      }
    >
      <div className="space-y-4">
        {notice && (
          <Alert
            color={notice.color}
            variant="light"
            withCloseButton
            onClose={() => setNotice(null)}
            icon={<AppIcon name={notice.color === 'green' ? 'circle-check' : notice.color === 'red' ? 'circle-x' : 'info'} />}
          >
            <Text size="sm">{notice.text}</Text>
          </Alert>
        )}

        {!twoFactor && (
          <Alert color="yellow" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">
              Two-factor sign-in is off for your account. Turn it on so a password alone is not enough to get in.
            </Text>
          </Alert>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* profile summary */}
          <div className={`${CARD} p-5`}>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-subtle text-xl font-medium text-brand-dark">
                {initials(account.name)}
              </div>
              <div className="mt-3 text-base font-medium text-gray-800">{account.name}</div>
              <div className="text-xs text-gray-500">@{account.username}</div>
              <div className="mt-3 flex gap-2">
                <Badge variant="light" color="blue" radius="sm" size="sm">
                  {account.role}
                </Badge>
                <Badge variant="outline" color={twoFactor ? 'green' : 'gray'} radius="sm" size="sm">
                  2FA {twoFactor ? 'on' : 'off'}
                </Badge>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* details */}
            <div className={`${CARD} p-5`}>
              <SectionTitle>Account details</SectionTitle>
              <Field label="Full name" value={account.name} />
              <Field label="Username" value={account.username} />
              <Field label="Email" value={account.email} />
              <Field label="Phone" value={account.phone} />
              <Field label="Role" value={account.role} />
              <p className="mt-2 text-xs text-gray-500">
                These details are managed by an administrator on the Users page.
              </p>
            </div>

            {/* two-factor */}
            <div className={`${CARD} p-5`}>
              <SectionTitle>Two-factor sign-in</SectionTitle>
              <div className="mt-2 flex items-start justify-between gap-4 rounded-md border border-gray-200 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                    <AppIcon name="shield" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-800">Emailed sign-in code</div>
                    <div className="text-xs text-gray-500">
                      After your password you enter a 6-digit code sent to {account.email}. The code expires in 5
                      minutes and works once.
                    </div>
                  </div>
                </div>
                <Switch
                  checked={twoFactor}
                  onChange={() => setTwoFactorOpen(true)}
                  aria-label="Two-factor authentication"
                />
              </div>
            </div>

            {/* sessions */}
            <div className={`${CARD} p-5`}>
              <SectionTitle>Your session</SectionTitle>
              <ul className="mt-2 space-y-2">
                {[
                  { icon: 'clock', text: `You are signed out after ${IDLE_MINUTES} minutes without activity.` },
                  { icon: 'hourglass', text: `No session lasts longer than ${ABSOLUTE_HOURS} hours, whatever the activity.` },
                ].map((r) => (
                  <li
                    key={r.icon}
                    className="flex items-start gap-2.5 rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-700"
                  >
                    <AppIcon name={r.icon} className="mt-0.5 shrink-0 text-gray-400" />
                    {r.text}
                  </li>
                ))}
              </ul>
              {/* every device at once, e.g. after signing in on a shared or lost computer */}
              <div className="mt-3 flex items-center justify-between gap-4 rounded-md border border-gray-200 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-800">Sign out everywhere</div>
                  <div className="text-xs text-gray-500">
                    Ends your sessions on every computer and phone, this one included. Useful after using a shared or lost
                    device.
                  </div>
                </div>
                <Button
                  size="xs"
                  variant="light"
                  color="red"
                  leftSection={<AppIcon name="log-out" size={14} />}
                  onClick={() => {
                    setAllError(null)
                    setConfirmAll(true)
                  }}
                >
                  Sign out everywhere
                </Button>
              </div>
            </div>

            {/* password */}
            <div className={`${CARD} p-5`}>
              <SectionTitle>Password</SectionTitle>
              <div className="mt-2 flex items-center justify-between gap-4 rounded-md border border-gray-200 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                    <AppIcon name="key-round" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-800">Change your password</div>
                    <div className="text-xs text-gray-500">
                      You need your current password. Forgot it? Sign out and use Forgot password on the sign-in page.
                    </div>
                  </div>
                </div>
                <Button size="xs" variant="light" onClick={() => setChangingPassword(true)}>
                  Change password
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal
        opened={confirmAll}
        onClose={() => !signingOutAll && setConfirmAll(false)}
        title="Sign out everywhere?"
        centered
        size="sm"
      >
        <Text size="sm" c="dimmed">
          You will be signed out on every device, including this one, and will need to sign in again.
        </Text>
        {allError && (
          <Text size="xs" c="red" mt="sm">
            {allError}
          </Text>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="default" onClick={() => setConfirmAll(false)} disabled={signingOutAll}>
            Cancel
          </Button>
          <Button color="red" loading={signingOutAll} onClick={signOutEverywhere}>
            Sign out everywhere
          </Button>
        </div>
      </Modal>

      <ChangePasswordDialog
        opened={changingPassword}
        onClose={() => setChangingPassword(false)}
        onChanged={(text) => setNotice({ color: 'green', text })}
      />

      <TwoFactorDialog
        opened={twoFactorOpen}
        enabled={twoFactor}
        email={account.email}
        onClose={() => setTwoFactorOpen(false)}
        onDone={(text) => setNotice({ color: 'green', text })}
      />
    </DashboardLayout>
  )
}

// #endregion
