/**
 * ==========================================================================================
 *  USER DIALOGS: the New user (invite) and Edit user form on the Users page
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link UserDialog} / {@link UserForm}: opens empty (New user) or filled in from the chosen user (Edit)
 *   2. {@link findErrors}: checks the names, email, phone and role before anything is sent
 *   3. With branches, a "Branch" picker ({@link Place}) replaces the Region box: choosing Head Branch or a branch
 *      fills the user's region from that place and makes the Role picker ({@link roleChoices}) list only its roles.
 *      Without branches (e.g. an Individual account) the Region box and the full role list stay
 *   4. Edit only: a new role or branch is a request that waits for approval (v5), so an optional "Reason" box
 *      appears when the role changes; your own role and branch are locked ({@link UserDialogProps}.roleLockedReason)
 *   5. {@link UserInput}: what the form hands back to the Users page, which calls the API
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Alert, Button, Modal, Select, SimpleGrid, Text, TextInput, Textarea } from '@mantine/core'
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
  /** why the role changes (Edit only, optional), sent with the request */
  reason?: string
}

/** The fields that can show an error. */
type Errors = Partial<Record<'firstName' | 'lastName' | 'email' | 'phone' | 'roleId' | 'place', string>>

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

/** A role the user can be given, with the branch it belongs to (branchId null = head office). */
export type RoleChoice = { id: string; name: string; branchId: string | null; branch: string }

/** A place a user can work: Head Branch (branchId null) or one branch, with the region it is in. */
export type Place = { branchId: string | null; name: string; region: string }

/** The Branch picker's value for Head Branch (a picker value cannot be null). */
const HEAD = 'head'

/** The picker value of a place or role's branch. */
const placeKey = (branchId: string | null) => branchId ?? HEAD

/** The Role picker's list: the roles of one place, by name. */
function roleChoices(roles: RoleChoice[], key: string | null) {
  return roles.filter((r) => key === null || placeKey(r.branchId) === key).map((r) => ({ value: r.id, label: r.name }))
}

// #endregion

// #region New / edit user

/** The props of the user form. */
type UserDialogProps = {
  opened: boolean
  /** null means a new user is being invited */
  user: CompanyUser | null
  /** the roles from GET /api/v1/roles, each with its branch */
  roles: RoleChoice[]
  /** where a user can work (Head Branch first, then the branches); empty = no branches, the Region box shows */
  places: Place[]
  saving?: boolean
  /** a message from the API, shown inside the dialog */
  serverError?: string | null
  /** why the role and branch cannot change (e.g. it is your own); null = they can */
  roleLockedReason?: string | null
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
function UserForm({ user, roles, places, saving = false, serverError, roleLockedReason, onClose, onSubmit }: UserDialogProps) {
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
  const withBranches = places.length > 0
  // the chosen place: the user's role's branch when editing, the only place if there is one, else none yet
  const [place, setPlace] = useState<string | null>(() => {
    const current = roles.find((r) => r.id === user?.roleId)
    if (current) return placeKey(current.branchId)
    return places.length === 1 ? placeKey(places[0].branchId) : null
  })
  const [errors, setErrors] = useState<Errors>({})
  const [reason, setReason] = useState('')
  const locked = !!roleLockedReason
  // a changed role on an existing user is sent for approval
  const roleChanged = editing && !!roleId && roleId !== user?.roleId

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
    if (withBranches && !place) found.place = 'Select a branch'
    setErrors(found)
    if (Object.keys(found).length > 0 || !roleId) return
    // with branches, the region comes from the chosen place (kept as typed when that place has none)
    const where = places.find((p) => placeKey(p.branchId) === place)
    onSubmit({ ...trimmed, region: where?.region || trimmed.region, roleId, reason: roleChanged ? reason.trim() : undefined })
  }

  /** Picks a place; a role from another place is cleared. */
  const choosePlace = (key: string | null) => {
    setPlace(key)
    if (roleId && !roles.some((r) => r.id === roleId && placeKey(r.branchId) === key)) setRoleId(null)
    setErrors((x) => ({ ...x, place: undefined, roleId: undefined }))
  }

  const chosen = roles.find((r) => r.id === roleId) ?? null
  // the line under each picker says what the choice means
  const placeHint = !place
    ? 'Where this user works'
    : place === HEAD
      ? 'Head Branch: works across all branches'
      : `Branch user: works only in ${places.find((p) => p.branchId === place)?.name ?? 'this branch'}`
  const roleHint = !chosen ? 'The role decides what this user can do' : roleStyle(chosen.name).level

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
        {withBranches ? (
          <Select
            label="Branch"
            withAsterisk
            description={placeHint}
            placeholder="Select branch"
            size="sm"
            data={places.map((p) => ({ value: placeKey(p.branchId), label: p.name }))}
            searchable={places.length > 8}
            maxDropdownHeight={300}
            allowDeselect={false}
            value={place}
            onChange={choosePlace}
            disabled={locked}
            error={errors.place}
          />
        ) : (
          <TextInput label="Region" placeholder="Dar es Salaam" {...field('region')} />
        )}
        <TextInput label="District" placeholder="Kinondoni" {...field('district')} />
        <Select
          label="Role"
          withAsterisk
          description={roleHint}
          placeholder={withBranches && !place ? 'Select a branch first' : 'Select role'}
          disabled={locked || (withBranches && !place)}
          size="sm"
          data={roleChoices(roles, withBranches ? place : null)}
          maxDropdownHeight={300}
          allowDeselect={false}
          value={roleId}
          onChange={(v) => {
            setRoleId(v)
            setErrors((x) => ({ ...x, roleId: undefined }))
          }}
          error={errors.roleId}
        />
      </SimpleGrid>

      {locked && (
        <Text size="xs" c="dimmed">
          {roleLockedReason}
        </Text>
      )}

      {roleChanged && (
        <>
          <Textarea
            label="Reason for the change"
            description="Optional. The approvers see it."
            placeholder="e.g. Arusha needs a second accountant"
            autosize
            minRows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.currentTarget.value)}
          />
          <Alert color="blue" variant="light" icon={<AppIcon name="list-ordered" />}>
            <Text size="sm">
              A new role or branch needs approval. The user keeps their current role until the last approver agrees.
            </Text>
          </Alert>
        </>
      )}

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
