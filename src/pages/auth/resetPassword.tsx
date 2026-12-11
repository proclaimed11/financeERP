/**
 * ==========================================================================================
 *  RESET PASSWORD: the page where a user enters the emailed code and chooses a new password
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ResetPassword}: step 1, email and the 6-digit code
 *   2. {@link verifyResetCodeRequest}: "Check code" makes sure the code is right before asking for a password
 *      (the code is not used up yet)
 *   3. Step 2: the new password twice; {@link resetPasswordRequest} uses the code and saves the password
 *   4. {@link fieldFor}: a refusal from the backend is shown under the field it is about
 *   5. On success: "Go to sign in"
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../components/appIcon'
import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Alert, Button, PasswordInput, Text, TextInput } from '@mantine/core'
import { AuthLayout } from './authLayout'
import { MIN_PASSWORD, resetPasswordSchema, type ResetPasswordInput } from '../../api/schemas'
import { resetPasswordRequest, verifyResetCodeRequest } from '../../api/auth'
import { validateForm, type FieldErrors } from '../../utils/zodErrors'

// #region Helpers

/** What the forgot password page passes along: the email. */
type LocationState = { email?: string } | null
/** One message per field. */
type Errors = FieldErrors<ResetPasswordInput>

/** Step 1 rule: the email and a 6-digit code. */
const codeStepSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

/** Which field a backend message is about; the order matters ("No pending password reset..." also says password). */
function fieldFor(message: string): keyof Errors | null {
  const m = message.toLowerCase()
  if (m.includes('pending')) return 'email'
  if (m.includes('code') || m.includes('otp')) return 'code'
  if (m.includes('password')) return 'newPassword'
  return null
}

// #endregion

// #region Page

/** The reset password page. */
export function ResetPassword() {
  const navigate = useNavigate()
  const state = useLocation().state as LocationState

  const [email, setEmail] = useState(state?.email ?? '')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  // an error that does not belong to one field, like a network problem
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  // true once the code was checked: the password fields show
  const [checked, setChecked] = useState(false)

  const clear = (key: keyof Errors) => {
    setErrors((e) => ({ ...e, [key]: undefined }))
    setFormError(null)
  }

  /** Step 1: checks the email and code with the server before asking for a password. */
  const checkCode = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const result = validateForm<{ email: string; code: string }>(codeStepSchema, { email, code })
    if (result.errors) return setErrors(result.errors)
    setErrors({})
    setLoading(true)
    try {
      await verifyResetCodeRequest(result.data.email, result.data.code)
      setEmail(result.data.email)
      setChecked(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The code could not be checked. Please try again.'
      const field = fieldFor(message)
      if (field === 'email') setErrors({ email: message })
      else if (field) setErrors({ code: message })
      else setFormError(message)
    } finally {
      setLoading(false)
    }
  }

  /** Step 2: checks the new password, then saves it with the code. */
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const result = validateForm<ResetPasswordInput>(resetPasswordSchema, {
      email,
      code,
      newPassword: password,
      confirm,
    })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    setLoading(true)
    try {
      const res = await resetPasswordRequest(result.data.email, result.data.code, result.data.newPassword)
      setDone(res.message ?? 'Your password was changed. You can sign in with the new password.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not reset the password. Please try again.'
      const field = fieldFor(message)
      // a code that expired meanwhile: back to step 1 to fix it
      if (field === 'code' || field === 'email') setChecked(false)
      if (field) setErrors({ [field]: message })
      else setFormError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <div className="w-full">
        <div className="mb-6 text-center">
          <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
            <AppIcon name={done ? 'circle-check' : 'lock-keyhole'} size={24} strokeWidth={1.5} />
          </div>
          <Text size="md" fw={600} mt="sm">
            {done ? 'Password reset' : 'Set a new password'}
          </Text>
          <Text size="sm" c="dimmed" mt={4}>
            {done
              ? 'You can now sign in with your new password.'
              : checked
                ? 'Code accepted. Now choose a new password.'
                : 'Enter the code we emailed you.'}
          </Text>
        </div>

        {done ? (
          <div className="space-y-4">
            <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
              <Text size="sm">{done}</Text>
            </Alert>
            <Button fullWidth onClick={() => navigate('/login', { replace: true })}>
              Go to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void (checked ? submit(e) : checkCode(e))} noValidate className="space-y-4">
            {checked ? (
              <div className="flex items-center justify-between rounded-md bg-brand-subtle/50 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 text-gray-700">
                  <AppIcon name="circle-check" size={14} />
                  Code checked for {email}
                </span>
                <button type="button" className="text-brand-dark hover:underline" onClick={() => setChecked(false)}>
                  Change
                </button>
              </div>
            ) : (
              <>
                <TextInput
                  label="Email"
                  placeholder="you@company.com"
                  type="email"
                  autoComplete="email"
                  leftSection={<AppIcon name="mail" />}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.currentTarget.value)
                    clear('email')
                  }}
                  error={errors.email}
                />

                <TextInput
                  label="6-digit code"
                  description="Expires 5 minutes after it was sent and works once"
                  placeholder="000000"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus={!!state?.email}
                  styles={{
                    input: {
                      letterSpacing: 8,
                      textAlign: 'center',
                      fontSize: 18,
                    },
                  }}
                  value={code}
                  onChange={(e) => {
                    setCode(e.currentTarget.value.replace(/\D/g, ''))
                    clear('code')
                  }}
                  error={errors.code}
                />
              </>
            )}

            {checked && (
              <>
                <PasswordInput
                  label="New password"
                  description={`At least ${MIN_PASSWORD} characters`}
                  placeholder="New password"
                  autoComplete="new-password"
                  leftSection={<AppIcon name="lock-keyhole" />}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.currentTarget.value)
                    clear('newPassword')
                    clear('confirm')
                  }}
                  error={errors.newPassword}
                />

                <PasswordInput
                  label="Confirm new password"
                  placeholder="Repeat the new password"
                  autoComplete="new-password"
                  leftSection={<AppIcon name="lock-keyhole" />}
                  value={confirm}
                  onChange={(e) => {
                    setConfirm(e.currentTarget.value)
                    clear('confirm')
                  }}
                  error={errors.confirm}
                />
              </>
            )}

            {formError && (
              <Text size="xs" c="red">
                {formError}
              </Text>
            )}

            <Button type="submit" fullWidth loading={loading}>
              {checked ? 'Reset password' : 'Check code'}
            </Button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-between text-xs">
          <Link to="/login" className="inline-flex items-center gap-1 text-brand-dark no-underline hover:underline">
            <AppIcon name="arrow-left" size={12} />
            Back to sign in
          </Link>
          {!done && (
            <Link
              to="/forgot-password"
              state={{ email: email.trim() }}
              className="text-brand-dark no-underline hover:underline"
            >
              Send a new code
            </Link>
          )}
        </div>
      </div>
    </AuthLayout>
  )
}

// #endregion
