/**
 * ==========================================================================================
 *  LOGIN: the sign-in page (email + password)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Login}: checks the form, then calls onLogin (the auth context signs in with the backend)
 *   2. A refusal is shown under the form; when the account is locked ({@link isLocked}) it also offers
 *      "Unlock my account", which opens the Account locked page with the email filled in
 *   3. "Forgot password?" sits at the right end of the Password label; Sign in spans the full width
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../components/appIcon'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, PasswordInput, Text, TextInput } from '@mantine/core'
import { AuthLayout } from './authLayout'
import { loginSchema } from '../../api/schemas'
import { validateForm, type FieldErrors } from '../../utils/zodErrors'

// #region Helpers

/** True when the backend says the account is locked or still needs its unlock code. */
const isLocked = (message: string) => /locked|verification required/i.test(message)

// #endregion

// #region Page

/** What the page needs from outside. */
type LoginProps = {
  /** called with the entered email and password, throw an Error to show a message */
  onLogin?: (email: string, password: string) => Promise<void> | void
}

/** The form's values. */
type Values = { email: string; password: string }

/** The sign-in page. */
export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<FieldErrors<Values>>({})
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const result = validateForm<Values>(loginSchema, { email, password })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    setLoading(true)
    try {
      await onLogin?.(result.data.email, result.data.password)
    } catch (err) {
      // for example "Invalid email or password"
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} noValidate className="w-full space-y-5">
        <div className="text-center">
          <Text size="md" fw={600} mt="sm">
            Welcome Back
          </Text>
          <Text size="sm" c="dimmed" mt={4}>
            Sign in with your email and password.
          </Text>
        </div>

        <TextInput
          label="Email"
          placeholder="you@company.com"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.currentTarget.value)
            setErrors((x) => ({ ...x, email: undefined }))
            setError(null)
          }}
          leftSection={<AppIcon name="mail" />}
          error={errors.email}
        />

        <div>
          <PasswordInput
            label={
              <span className="flex w-full items-center justify-between gap-2">
                <span>Password</span>
                <Link to="/forgot-password" className="text-xs font-normal text-brand-dark no-underline hover:underline">
                  Forgot password?
                </Link>
              </span>
            }
            labelProps={{ className: 'w-full' }}
            placeholder="Your password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.currentTarget.value)
              setErrors((x) => ({ ...x, password: undefined }))
              setError(null)
            }}
            leftSection={<AppIcon name="lock-keyhole" />}
            error={errors.password}
          />
        </div>

        {error && (
          <Text size="xs" c="red">
            {error}
            {isLocked(error) && (
              <>
                {' '}
                <Link to="/account-locked" state={{ email: email.trim() }} className="font-medium text-brand-dark hover:underline">
                  Unlock my account
                </Link>
              </>
            )}
          </Text>
        )}

        <Button type="submit" loading={loading} fullWidth>
          Sign in
        </Button>

        {/* the new public screens: company sign-up and invited-user activation */}
        <div className="space-y-1 text-center text-xs">
          <div>
            <span className="text-gray-500">New company? </span>
            <Link to="/register" className="text-brand-dark no-underline hover:underline">
              Register your company
            </Link>
          </div>
          <div>
            <span className="text-gray-500">Got an invitation? </span>
            <Link to="/accept-invitation" className="text-brand-dark no-underline hover:underline">
              Activate your account
            </Link>
          </div>
        </div>
      </form>
    </AuthLayout>
  )
}

// #endregion
