/**
 * ==========================================================================================
 *  CHANGE PASSWORD DIALOG: a signed-in user changes their password from the My Account page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ChangePasswordDialog}: opens a fresh form each time ({@link ChangePasswordForm})
 *   2. {@link check}: the current password, a new one of at least 8 characters, typed twice, not the same as the old
 *   3. {@link changePasswordRequest}: the backend checks the current password and saves the new one
 *   4. On success the dialog closes and the page shows a green message; a refusal shows under the field it is about
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState, type FormEvent } from 'react'
import { Button, Modal, PasswordInput, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { changePasswordRequest } from '../../api/auth'
import { MIN_PASSWORD } from '../../api/schemas'

// #region Checks

/** The three boxes. */
type Values = { current: string; next: string; confirm: string }
/** One message per box. */
type Errors = Partial<Record<keyof Values, string>>

/** The checks done before anything is sent. */
function check(v: Values): Errors {
  const e: Errors = {}
  if (!v.current) e.current = 'Enter your current password'
  if (v.next.length < MIN_PASSWORD) e.next = `At least ${MIN_PASSWORD} characters`
  else if (v.next === v.current) e.next = 'Choose a password different from the current one'
  if (v.confirm !== v.next) e.confirm = 'The two passwords do not match'
  return e
}

// #endregion

// #region Dialog

/** The props: open or not, close, and what to do once the password was changed (gets the server's message). */
type Props = { opened: boolean; onClose: () => void; onChanged: (message: string) => void }

/** The dialog; the form inside is rebuilt each time it opens, so no old typing is left behind. */
export function ChangePasswordDialog({ opened, onClose, onChanged }: Props) {
  return (
    <Modal opened={opened} onClose={onClose} title="Change password" centered size="sm">
      {opened && <ChangePasswordForm onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}

/** The form: current password, new password, confirm. */
function ChangePasswordForm({ onClose, onChanged }: Omit<Props, 'opened'>) {
  const [values, setValues] = useState<Values>({ current: '', next: '', confirm: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  /** Updates one box and clears its message. */
  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.currentTarget.value
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((x) => ({ ...x, [key]: undefined }))
    setFormError(null)
  }

  /** Checks, sends, and reports back. */
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found = check(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      const res = await changePasswordRequest(values.current, values.next)
      onChanged(res.message ?? 'Your password was changed. Use the new one next time you sign in.')
      onClose()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not change the password. Please try again.'
      // "current password is wrong" goes under that box; anything else under the form
      if (/current|incorrect|wrong|invalid password/i.test(message)) setErrors({ current: message })
      else setFormError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <PasswordInput
        label="Current password"
        autoComplete="current-password"
        leftSection={<AppIcon name="lock-keyhole" />}
        value={values.current}
        onChange={set('current')}
        error={errors.current}
        data-autofocus
      />
      <PasswordInput
        label="New password"
        description={`At least ${MIN_PASSWORD} characters`}
        autoComplete="new-password"
        leftSection={<AppIcon name="key-round" />}
        value={values.next}
        onChange={set('next')}
        error={errors.next}
      />
      <PasswordInput
        label="Confirm new password"
        autoComplete="new-password"
        leftSection={<AppIcon name="key-round" />}
        value={values.confirm}
        onChange={set('confirm')}
        error={errors.confirm}
      />
      {formError && (
        <Text size="xs" c="red">
          {formError}
        </Text>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="default" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Change password
        </Button>
      </div>
    </form>
  )
}

// #endregion
