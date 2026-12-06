/**
 * ==========================================================================================
 *  ACCEPT INVITATION: an invited user types the emailed code and chooses a password (real backend)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. An admin adds the user on the Users page; the server emails a 6-digit code (valid 5 minutes)
 *   2. {@link AcceptInvitation}: the user enters email, code and a new password ({@link inviteSchema} checks them)
 *   3. {@link activateAccountRequest}: sends them to POST /api/v1/auth/reset-password (the code is a reset code)
 *   4. On success the user goes to sign in; an expired code is resent by the admin (Users page)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../components/appIcon'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, PasswordInput, Text, TextInput } from '@mantine/core'
import { z } from 'zod'
import { AuthLayout } from './authLayout'
import { validateForm, type FieldErrors } from '../../utils/zodErrors'
import { activateAccountRequest } from '../../api/auth'

// #region Form checks

/** The API asks for passwords of at least 12 characters. */
const INVITE_MIN_PASSWORD = 12

/** Checks the email, the 6-digit code and the two passwords. */
const inviteSchema = z
  .object({
    email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    newPassword: z.string().min(INVITE_MIN_PASSWORD, `Password must be at least ${INVITE_MIN_PASSWORD} characters`),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'The two passwords do not match' })

/** The form values. */
type InviteValues = z.infer<typeof inviteSchema>

// #endregion

// #region Page

/** The Activate your account page. */
export function AcceptInvitation() {
  const navigate = useNavigate()
  // an invitation link may carry the email: /accept-invitation?email=john@example.com
  const [params] = useSearchParams()

  const [values, setValues] = useState<InviteValues>({
    email: params.get('email') ?? '',
    otp: '',
    newPassword: '',
    confirm: '',
  })
  const [errors, setErrors] = useState<FieldErrors<InviteValues>>({})
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string>()

  const set = (key: keyof InviteValues, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((x) => ({ ...x, [key]: undefined, ...(key === 'newPassword' ? { confirm: undefined } : {}) }))
  }

  /** Checks the form, then activates the account on the server. */
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<InviteValues>(inviteSchema, values)
    if (result.errors) return setErrors(result.errors)
    setErrors({})
    setServerError(undefined)
    setBusy(true)
    try {
      await activateAccountRequest(values.email.trim(), values.otp, values.newPassword)
      setDone(true)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Could not activate the account.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <div className="w-full">
        <div className="mb-6 text-center">
          <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
            <AppIcon name={done ? 'circle-check' : 'user-round-plus'} size={24} strokeWidth={1.5} />
          </div>
          <Text size="md" fw={600} mt="sm">
            {done ? 'Account activated' : 'Activate your account'}
          </Text>
          <Text size="sm" c="dimmed" mt={4}>
            {done
              ? 'Welcome aboard. You can now sign in.'
              : 'You were invited to join. Enter the code from your invitation email and choose a password.'}
          </Text>
        </div>

        {done ? (
          <div className="space-y-4">
            <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
              <Text size="sm">Your password is set for {values.email}.</Text>
            </Alert>
            <Button fullWidth onClick={() => navigate('/login', { replace: true })}>
              Go to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <TextInput
              label="Email"
              placeholder="you@company.com"
              type="email"
              autoComplete="email"
              leftSection={<AppIcon name="mail" />}
              value={values.email}
              onChange={(e) => set('email', e.currentTarget.value)}
              error={errors.email}
            />

            <TextInput
              label="Invitation code"
              description="The 6-digit code from your invitation email"
              placeholder="000000"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              autoFocus={!!values.email}
              styles={{ input: { letterSpacing: 8, textAlign: 'center', fontSize: 18 } }}
              value={values.otp}
              onChange={(e) => set('otp', e.currentTarget.value.replace(/\D/g, ''))}
              error={errors.otp}
            />

            <PasswordInput
              label="Choose a password"
              description={`At least ${INVITE_MIN_PASSWORD} characters`}
              autoComplete="new-password"
              leftSection={<AppIcon name="lock-keyhole" />}
              value={values.newPassword}
              onChange={(e) => set('newPassword', e.currentTarget.value)}
              error={errors.newPassword}
            />

            <PasswordInput
              label="Confirm password"
              autoComplete="new-password"
              leftSection={<AppIcon name="lock-keyhole" />}
              value={values.confirm}
              onChange={(e) => set('confirm', e.currentTarget.value)}
              error={errors.confirm}
            />

            {serverError && (
              <Alert color="red" variant="light" icon={<AppIcon name="circle-x" />}>
                <Text size="sm">{serverError}</Text>
              </Alert>
            )}

            <Button type="submit" fullWidth loading={busy}>
              Activate my account
            </Button>
          </form>
        )}

        {!done && (
          <div className="mt-5 flex items-center justify-between text-xs">
            <Link to="/login" className="inline-flex items-center gap-1 text-brand-dark no-underline hover:underline">
              <AppIcon name="arrow-left" size={12} />
              Back to sign in
            </Link>
            <span className="text-gray-500">Code expired? Ask your admin to resend the invitation.</span>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

// #endregion
