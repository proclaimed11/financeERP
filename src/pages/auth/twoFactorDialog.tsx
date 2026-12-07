/**
 * ==========================================================================================
 *  TWO-FACTOR DIALOG: turns the emailed sign-in code on or off, from the My Account page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link TwoFactorDialog}: opens the right form for the current state
 *   2. Turning on ({@link EnableForm}): "Send code" ({@link requestEnableTwoFactorRequest}) emails a 6-digit code,
 *      then the code is entered and confirmed ({@link enableTwoFactorRequest})
 *   3. Turning off ({@link DisableForm}): the current password is entered ({@link disableTwoFactorRequest})
 *   4. On success the dialog closes, the page shows a message and the switch flips ({@link useAuth}.markTwoFactor)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState, type FormEvent } from 'react'
import { Button, Modal, PasswordInput, Text, TextInput } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { disableTwoFactorRequest, enableTwoFactorRequest, requestEnableTwoFactorRequest } from '../../api/auth'
import { useAuth } from '../../auth/authContext'

// #region Dialog

/** The props: open or not, whether 2FA is on now, close, and what to do once it changed (gets a message). */
type Props = { opened: boolean; enabled: boolean; email: string; onClose: () => void; onDone: (message: string) => void }

/** The dialog: the "turn on" form when 2FA is off, the "turn off" form when it is on (rebuilt each time it opens). */
export function TwoFactorDialog({ opened, enabled, email, onClose, onDone }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={enabled ? 'Turn off two-factor sign-in' : 'Turn on two-factor sign-in'}
      centered
      size="sm"
    >
      {opened &&
        (enabled ? (
          <DisableForm onClose={onClose} onDone={onDone} />
        ) : (
          <EnableForm email={email} onClose={onClose} onDone={onDone} />
        ))}
    </Modal>
  )
}

/** A readable message from a failed call. */
const reason = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback)

// #endregion

// #region Turning on

/** Send a code to the email, then enter it. */
function EnableForm({ email, onClose, onDone }: Omit<Props, 'opened' | 'enabled'>) {
  const { markTwoFactor } = useAuth()
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** Asks the backend to email the code. */
  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      await requestEnableTwoFactorRequest()
      setSent(true)
      setCode('')
    } catch (err) {
      setError(reason(err, 'Could not send the code. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  /** Sends the code; on success two-factor is on. */
  const confirm = async (e: FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) {
      setError('Enter the 6-digit code from the email')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await enableTwoFactorRequest(code)
      markTwoFactor(true)
      onDone(res.message ?? 'Two-factor sign-in is on. You will get an emailed code at every sign-in.')
      onClose()
    } catch (err) {
      setError(reason(err, 'Could not turn on two-factor sign-in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (!sent) {
    return (
      <div className="space-y-3">
        <Text size="sm" c="dimmed">
          After your password you will also enter a 6-digit code sent to <b>{email}</b>. First we send a code there to
          check that the email reaches you.
        </Text>
        {error && (
          <Text size="xs" c="red">
            {error}
          </Text>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="default" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button leftSection={<AppIcon name="mail" />} loading={busy} onClick={send}>
            Send code
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={confirm} noValidate className="space-y-3">
      <Text size="sm" c="dimmed">
        We sent a 6-digit code to <b>{email}</b>. It expires in 5 minutes.
      </Text>
      <TextInput
        label="6-digit code"
        placeholder="000000"
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={6}
        data-autofocus
        styles={{ input: { letterSpacing: 8, textAlign: 'center', fontSize: 18 } }}
        value={code}
        onChange={(e) => {
          setCode(e.currentTarget.value.replace(/\D/g, ''))
          setError(null)
        }}
        error={error}
      />
      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="subtle" size="xs" onClick={send} disabled={busy}>
          Send a new code
        </Button>
        <div className="flex gap-2">
          <Button variant="default" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Turn on
          </Button>
        </div>
      </div>
    </form>
  )
}

// #endregion

// #region Turning off

/** Enter the current password to turn it off. */
function DisableForm({ onClose, onDone }: Pick<Props, 'onClose' | 'onDone'>) {
  const { markTwoFactor } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** Sends the password; on success two-factor is off. */
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password) {
      setError('Enter your current password')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await disableTwoFactorRequest(password)
      markTwoFactor(false)
      onDone(res.message ?? 'Two-factor sign-in is off. Only your password is needed to sign in.')
      onClose()
    } catch (err) {
      setError(reason(err, 'Could not turn off two-factor sign-in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <Text size="sm" c="dimmed">
        Without two-factor, a password alone is enough to get into your account. Enter your current password to
        confirm.
      </Text>
      <PasswordInput
        label="Current password"
        autoComplete="current-password"
        leftSection={<AppIcon name="lock-keyhole" />}
        data-autofocus
        value={password}
        onChange={(e) => {
          setPassword(e.currentTarget.value)
          setError(null)
        }}
        error={error}
      />
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="default" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" color="red" loading={busy}>
          Turn off
        </Button>
      </div>
    </form>
  )
}

// #endregion
