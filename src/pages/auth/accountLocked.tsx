/**
 * ==========================================================================================
 *  ACCOUNT LOCKED: unlocks an account after too many wrong passwords, with a code sent by email
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link AccountLocked}: the email (filled in when coming from the sign-in page)
 *   2. {@link requestUnlockCodeRequest}: "Send unlock code" emails a 6-digit code (resend after 60 seconds)
 *   3. {@link verifyUnlockCodeRequest}: "Unlock my account" sends the code; the account is unlocked
 *   4. Done: "Go to sign in" (the password is still needed)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../components/appIcon'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Alert, Button, Text, TextInput } from '@mantine/core'
import { z } from 'zod'
import { AuthLayout } from './authLayout'
import { validateForm } from '../../utils/zodErrors'
import { requestUnlockCodeRequest, verifyUnlockCodeRequest } from '../../api/auth'

// #region Rules

/** What the sign-in page passes along: the email. */
type LocationState = { email?: string } | null

/** Seconds before another code can be sent (server rule). */
const RESEND_WAIT = 60

/** Step 1 rule: a valid email. */
const emailSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
})
/** Step 2 rule: a 6-digit code. */
const codeSchema = z.object({ otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') })

/** A server error in words. */
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

// #endregion

// #region Page

/** The Account locked page: email -> unlock code -> unlocked. */
export function AccountLocked() {
  const navigate = useNavigate()
  const state = useLocation().state as LocationState

  // 'email' ask for the email, 'code' enter the unlock code, 'done' unlocked
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email')
  const [email, setEmail] = useState(state?.email ?? '')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [wait, setWait] = useState(0)
  const [done, setDone] = useState('')

  // counts the resend wait down once a second
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  /** Asks the server to email an unlock code (step 1, and "Send a new code"). */
  const requestCode = async (address: string) => {
    setLoading(true)
    try {
      await requestUnlockCodeRequest(address)
      setStep('code')
      setOtp('')
      setWait(RESEND_WAIT)
    } catch (err) {
      setError(messageOf(err, 'The code could not be sent. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  /** Step 1: checks the email, then sends the code. */
  const sendCode = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ email: string }>(emailSchema, { email })
    if (result.errors) return setError(result.errors.email)
    setError(undefined)
    setEmail(result.data.email)
    void requestCode(result.data.email)
  }

  /** Step 2: checks the code, then unlocks the account. */
  const unlock = async (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ otp: string }>(codeSchema, { otp })
    if (result.errors) return setError(result.errors.otp)
    setError(undefined)
    setLoading(true)
    try {
      const res = await verifyUnlockCodeRequest(email, result.data.otp)
      setDone(res?.message ?? 'Account verified. You may now sign in with your password.')
      setStep('done')
    } catch (err) {
      setError(messageOf(err, 'The code could not be checked. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const header = {
    email: {
      icon: 'lock-keyhole',
      title: 'Your account is locked',
      text: 'Too many wrong passwords. Unlock it now with a code sent to your email.',
    },
    code: { icon: 'mail', title: 'Enter the unlock code', text: `If ${email} is locked, a 6-digit code is on its way to it.` },
    done: { icon: 'circle-check', title: 'Account unlocked', text: 'You can now sign in with your password.' },
  }[step]

  return (
    <AuthLayout>
      <div className="w-full">
        <div className="mb-6 text-center">
          <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
            <AppIcon name={header.icon} size={24} strokeWidth={1.5} />
          </div>
          <Text size="md" fw={600} mt="sm">
            {header.title}
          </Text>
          <Text size="sm" c="dimmed" mt={4}>
            {header.text}
          </Text>
        </div>

        {step === 'email' && (
          <form onSubmit={sendCode} noValidate className="space-y-4">
            <TextInput
              label="Email"
              placeholder="you@company.com"
              type="email"
              autoComplete="email"
              autoFocus
              leftSection={<AppIcon name="mail" />}
              value={email}
              onChange={(e) => {
                setEmail(e.currentTarget.value)
                setError(undefined)
              }}
              error={error}
            />
            <Button type="submit" fullWidth loading={loading}>
              Send unlock code
            </Button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={(e) => void unlock(e)} noValidate className="space-y-4">
            <TextInput
              label="6-digit code"
              description="Expires 5 minutes after it was sent"
              placeholder="000000"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              styles={{ input: { letterSpacing: 8, textAlign: 'center', fontSize: 18 } }}
              value={otp}
              onChange={(e) => {
                setOtp(e.currentTarget.value.replace(/\D/g, ''))
                setError(undefined)
              }}
              error={error}
            />
            <Button type="submit" fullWidth loading={loading}>
              Unlock my account
            </Button>
            <div className="flex justify-between text-xs">
              <button
                type="button"
                className="text-gray-500 hover:underline"
                onClick={() => {
                  setError(undefined)
                  setStep('email')
                }}
              >
                Use another email
              </button>
              <button
                type="button"
                className="text-brand-dark hover:underline disabled:cursor-default disabled:text-gray-400 disabled:no-underline"
                disabled={wait > 0 || loading}
                onClick={() => {
                  setError(undefined)
                  void requestCode(email)
                }}
              >
                {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4">
            <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
              <Text size="sm">{done}</Text>
            </Alert>
            <Button fullWidth onClick={() => navigate('/login', { replace: true })}>
              Go to sign in
            </Button>
          </div>
        )}

        {step !== 'done' && (
          <div className="mt-5 flex items-center justify-between text-xs">
            <Link to="/login" className="inline-flex items-center gap-1 text-brand-dark no-underline hover:underline">
              <AppIcon name="arrow-left" size={12} />
              Back to sign in
            </Link>
            <Link to="/forgot-password" state={{ email: email.trim() }} className="text-brand-dark no-underline hover:underline">
              Forgot password?
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

// #endregion
