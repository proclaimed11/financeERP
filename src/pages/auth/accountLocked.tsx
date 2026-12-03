import { AppIcon } from '../../components/appIcon'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Alert, Button, Text, TextInput } from '@mantine/core'
import { z } from 'zod'
import { AuthLayout } from './authLayout'
import { validateForm } from '../../utils/zodErrors'

// UI ONLY: nothing is sent to a server yet.
// Later: "Send unlock code" -> POST /api/v1/auth/request-lockout-otp,
// "Unlock my account" -> POST /api/v1/auth/verify-lockout-otp

type LocationState = { email?: string } | null

const emailSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
})
const codeSchema = z.object({ otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') })

export function AccountLocked() {
  const navigate = useNavigate()
  const state = useLocation().state as LocationState

  // 'email' ask for the email, 'code' enter the unlock code, 'done' unlocked
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email')
  const [email, setEmail] = useState(state?.email ?? '')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string>()

  const sendCode = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ email: string }>(emailSchema, { email })
    if (result.errors) return setError(result.errors.email)
    setError(undefined)
    setEmail(result.data.email)
    // later: request the unlock code here
    setStep('code')
  }

  const unlock = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ otp: string }>(codeSchema, { otp })
    if (result.errors) return setError(result.errors.otp)
    setError(undefined)
    // later: verify the unlock code here
    setStep('done')
  }

  const header = {
    email: {
      icon: 'lock-keyhole',
      title: 'Your account is locked',
      text: 'Too many wrong passwords. It unlocks by itself after 30 minutes, or right now with a code sent to your email.',
    },
    code: { icon: 'mail', title: 'Enter the unlock code', text: `We sent a 6-digit code to ${email}.` },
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
            <Button type="submit" fullWidth>
              Send unlock code
            </Button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={unlock} noValidate className="space-y-4">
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
            <Button type="submit" fullWidth>
              Unlock my account
            </Button>
            <div className="text-center text-xs">
              <button
                type="button"
                className="text-brand-dark hover:underline"
                onClick={() => {
                  setOtp('')
                  setError(undefined)
                  setStep('email')
                }}
              >
                Send a new code
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4">
            <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
              <Text size="sm">Account verified. Sign in again with your password.</Text>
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
