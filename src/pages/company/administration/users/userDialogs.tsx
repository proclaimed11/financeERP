/**
 * ==========================================================================================
 *  USER DIALOGS: the New user (invite) and Edit user form on the Users page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link UserDialog} / {@link UserForm}: opens empty (New user) or filled in from the chosen user (Edit)
 *   2. {@link findErrors}: checks the names, email, phone and role before anything is sent
 *   3. {@link UserInput}: what the form hands back to the Users page, which calls the API
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Alert, Button, Modal, Select, SimpleGrid, Text, TextInput } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { roleStyle, type CompanyUser } from './usersData'

// #region Shapes and checks

/** A simple email check. */
const EMAIL = /^\S+@\S+\.\S+$/
/** A phone number: optional +, then 9 to 15 digits (e.g. +255700000001 or 0700000001). */
const PHONE = /^\+?\d{9,15}$/

/** What the form hands back to the page. */
export type UserInput = {
  firstName: string
  middleName: string
  lastName: string
  email: string
  phone: string
  position: string
  country: string
  region: string
  district: string
  roleId: string
}

/** The fields that can show an error. */
type Errors = Partial<Record<'firstName' | 'lastName' | 'email' | 'phone' | 'roleId', string>>

/** Checks the form; an empty result means it can be sent. */
function findErrors(v: Omit<UserInput, 'roleId'> & { roleId: string | null }): Errors {
  const found: Errors = {}
  if (!v.firstName) found.firstName = 'Enter a first name'
  if (!v.lastName) found.lastName = 'Enter a last name'
  if (!v.email) found.email = 'Enter an email address'
  else if (!EMAIL.test(v.email)) found.email = 'Enter a valid email address'
  if (v.phone && !PHONE.test(v.phone)) found.phone = 'Enter digits only, e.g. +255700000001'
  if (!v.roleId) found.roleId = 'Select a role'
  return found
}

/** An empty form. */
const EMPTY = {
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  phone: '',
  position: '',
  country: '',
  region: '',
  district: '',
}

// #endregion

// #region New / edit user

/** The props of the user form. */
type UserDialogProps = {
  opened: boolean
  /** null means a new user is being invited */
  user: CompanyUser | null
  /** the roles from GET /api/v1/roles */
  roles: { id: string; name: string }[]
  saving?: boolean
  /** a message from the API, shown inside the dialog */
  serverError?: string | null
  onClose: () => void
  onSubmit: (input: UserInput) => void
}

/** The New user / Edit user form (the fields are rebuilt each time it opens). */
export function UserDialog(props: UserDialogProps) {
  return (
    <Modal
      opened={props.opened}
      onClose={props.onClose}
      title={props.user ? 'Edit user' : 'New user'}
      centered
      size="lg"
    >
      {props.opened && <UserForm key={props.user?.id ?? 'new'} {...props} />}
    </Modal>
  )
}

/** The form fields, filled in from the user (Edit) or empty (New user). */
function UserForm({ user, roles, saving = false, serverError, onClose, onSubmit }: UserDialogProps) {
  const editing = user !== null
  const [form, setForm] = useState(() =>
    user
      ? {
          firstName: user.firstName,
          middleName: user.middleName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          position: user.position,
          country: user.country,
          region: user.region,
          district: user.district,
        }
      : EMPTY,
  )
  const [roleId, setRoleId] = useState<string | null>(user?.roleId ?? null)
  const [errors, setErrors] = useState<Errors>({})

  /** One text field bound to the form. */
  const field = (key: keyof typeof EMPTY) => ({
    size: 'sm' as const,
    value: form[key],
    error: errors[key as keyof Errors],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value
      setForm((f) => ({ ...f, [key]: value }))
      setErrors((x) => ({ ...x, [key]: undefined }))
    },
  })

  const submit = () => {
    const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof EMPTY
    const found = findErrors({ ...trimmed, roleId })
    setErrors(found)
    if (Object.keys(found).length > 0 || !roleId) return
    onSubmit({ ...trimmed, roleId })
  }

  const roleName = roles.find((r) => r.id === roleId)?.name ?? null

  return (
    <div className="space-y-4">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <TextInput label="First name" withAsterisk placeholder="Asha" {...field('firstName')} />
        <TextInput label="Middle name" placeholder="Neema" {...field('middleName')} />
        <TextInput label="Last name" withAsterisk placeholder="Mrema" {...field('lastName')} />
        <TextInput label="Email" withAsterisk type="email" placeholder="asha@company.co.tz" {...field('email')} />
        <TextInput label="Phone" placeholder="+255700000001" inputMode="tel" maxLength={20} {...field('phone')} />
        <TextInput label="Position" placeholder="Accountant" {...field('position')} />
        <TextInput label="Country" placeholder="Tanzania" {...field('country')} />
        <TextInput label="Region" placeholder="Dar es Salaam" {...field('region')} />
        <TextInput label="District" placeholder="Kinondoni" {...field('district')} />
        <Select
          label="Role"
          withAsterisk
          description={roleName ? roleStyle(roleName).level : 'The role decides what this user can do'}
          placeholder="Select role"
          size="sm"
          data={roles.map((r) => ({ value: r.id, label: r.name }))}
          allowDeselect={false}
          value={roleId}
          onChange={(v) => {
            setRoleId(v)
            setErrors((x) => ({ ...x, roleId: undefined }))
          }}
          error={errors.roleId}
        />
      </SimpleGrid>

      {!editing && (
        <Alert color="blue" variant="light" icon={<AppIcon name="mail" />}>
          <Text size="sm">An invitation email is sent to this address so the user can set their own password.</Text>
        </Alert>
      )}

      {serverError && (
        <Alert color="red" variant="light" icon={<AppIcon name="circle-x" />}>
          <Text size="sm">{serverError}</Text>
        </Alert>
      )}

      <div className="flex justify-end gap-2">
        <Button size="xs" variant="default" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button size="xs" loading={saving} leftSection={<AppIcon name={editing ? 'check' : 'send'} />} onClick={submit}>
          {editing ? 'Save changes' : 'Send invitation'}
        </Button>
      </div>
    </div>
  )
}

// #endregion
