/**
 * ==========================================================================================
 *  ROLE DIALOG: the New role / Edit role form, with the permission grid
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RoleDialog} / {@link RoleForm}: opens empty (New role) or filled in from the chosen role (Edit)
 *   2. {@link toggle}: ticking a box; any action also ticks View, unticking View clears the row. The "All" box
 *      ({@link toggleRow}) ticks or clears every action of that area at once
 *   3. The grid has one row per backend permission group, grouped under its sidebar section ({@link sectionOf}),
 *      and one column per action; a dash means the backend has
 *      no such permission (e.g. Reports can only be viewed). Only Admin's grid is locked: the built-in Manager and
 *      Accountant keep their names but their permissions can be changed
 *   4. A branch user's New role ({@link Props}.requestOnly) has no grid: it is a request for Head Branch to approve,
 *      and the permissions are chosen after approval by editing the role
 *   5. A Head Branch user's New role can tick "Create it in every branch instead" ({@link Props}.canAllBranches): each
 *      branch gets its own copy; the name check then skips Head Branch's names (the server skips branches that have it)
 *   6. {@link RoleInput}: what the form hands back to the Roles page, which saves it
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Alert, Button, Checkbox, Modal, Text, TextInput, Textarea } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { authorityOf, type RealPermission } from '../../../../api/roles'
import { PERMISSION_GROUPS, PERMISSION_SECTIONS, REAL_ACTIONS, groupLabel, sectionOf, type Role } from './rolesData'
import { ADMIN_CODE } from './rolesContext'

// #region Shapes and rules

/** What the form hands back to the page. */
export type RoleInput = {
  name: string
  description: string
  /** the chosen permissions, e.g. ["USER_MANAGEMENT:READ"] */
  permissions: string[]
  /** make it in every branch (each gets its own copy) instead of Head Branch */
  allBranches?: boolean
}

/** The props of the role form. */
type Props = {
  opened: boolean
  /** null means a new role is being created */
  role: Role | null
  existingNames: string[]
  /** every permission the backend has */
  catalogue: RealPermission[]
  /** why the name cannot be changed (Admin, or used by an approval level); null = editable */
  nameLockedReason?: string | null
  /** a branch user's new role: sent as a request to Head Branch, without permissions */
  requestOnly?: boolean
  /** a Head Branch user's new role: may be made in every branch at once */
  canAllBranches?: boolean
  onClose: () => void
  /** may answer a promise: the Save button spins until it settles */
  onSubmit: (input: RoleInput) => void | Promise<void>
}

/** The fields that can show an error. */
type Errors = Partial<Record<'name' | 'permissions', string>>

/** One row per group: the area, an "All" column, then one column per action. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_repeat(6,64px)] items-center gap-2'

/** Ticks or unticks one box: any action also ticks View; unticking View clears the whole row. */
function toggle(current: Set<string>, page: string, action: string, on: boolean, available: Set<string>): Set<string> {
  const next = new Set(current)
  const key = `${page}:${action}`
  if (on) {
    next.add(key)
    if (available.has(`${page}:READ`)) next.add(`${page}:READ`)
  } else if (action === 'READ') {
    REAL_ACTIONS.forEach((a) => next.delete(`${page}:${a.key}`))
  } else {
    next.delete(key)
  }
  return next
}

/** The "All" box: ticks every action the area has, or clears them all. */
function toggleRow(current: Set<string>, page: string, on: boolean, available: Set<string>): Set<string> {
  const next = new Set(current)
  REAL_ACTIONS.forEach((a) => {
    const key = `${page}:${a.key}`
    if (!available.has(key)) return
    if (on) next.add(key)
    else next.delete(key)
  })
  return next
}

// #endregion

// #region Dialog

/** The New role / Edit role window (the form is rebuilt each time it opens). */
export function RoleDialog(props: Props) {
  return (
    <Modal
      opened={props.opened}
      onClose={props.onClose}
      title={props.role ? 'Edit role' : props.requestOnly ? 'Request a new role' : 'New role'}
      size={props.requestOnly && !props.role ? 520 : 720}
      centered
    >
      {props.opened && <RoleForm key={props.role?.id ?? 'new'} {...props} />}
    </Modal>
  )
}

/** The form: name, description and the permission grid. */
function RoleForm({
  role,
  existingNames,
  catalogue,
  nameLockedReason,
  requestOnly = false,
  canAllBranches = false,
  onClose,
  onSubmit,
}: Props) {
  const editing = role !== null
  // a branch user's new role: name and description only, Head Branch approves it
  const asRequest = requestOnly && !editing
  const nameLocked = !!nameLockedReason
  // only Admin keeps its permissions (it can always open everything); Manager and Accountant can be changed
  const locked = !!role?.system && role.code === ADMIN_CODE

  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(role?.permissions ?? []))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [allBranches, setAllBranches] = useState(false)
  const everyBranch = canAllBranches && !editing && allBranches

  // what the backend offers, and the rows: the known groups first, then any new group the backend adds
  const available = new Set(catalogue.map(authorityOf))
  const rows = [
    ...PERMISSION_GROUPS.map((g) => g.page),
    ...[...new Set(catalogue.map((p) => p.page))].filter((p) => !PERMISSION_GROUPS.some((g) => g.page === p)),
  ].filter((page) => REAL_ACTIONS.some((a) => available.has(`${page}:${a.key}`)))
  // the rows under their sidebar sections; a section with no rows is left out
  const sections = PERMISSION_SECTIONS.map((name) => ({ name, pages: rows.filter((p) => sectionOf(p) === name) })).filter(
    (s) => s.pages.length > 0,
  )

  /** Changes one box. */
  const change = (page: string, action: string, on: boolean) => {
    if (locked) return
    setChosen((c) => toggle(c, page, action, on, available))
    setErrors((e) => ({ ...e, permissions: undefined }))
  }

  /** Ticks or clears a whole area from its "All" box. */
  const changeRow = (page: string, on: boolean) => {
    if (locked) return
    setChosen((c) => toggleRow(c, page, on, available))
    setErrors((e) => ({ ...e, permissions: undefined }))
  }

  const submit = async () => {
    if (saving) return
    const found: Errors = {}
    const n = name.trim()
    if (!n) found.name = 'Enter the role name'
    else if (!everyBranch && existingNames.some((x) => x.toLowerCase() === n.toLowerCase() && x !== role?.name)) {
      found.name = 'This role name is already used'
    }
    if (!locked && !asRequest && chosen.size === 0) found.permissions = 'Give the role at least one permission'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      await onSubmit({
        name: n,
        description: description.trim(),
        permissions: asRequest ? [] : [...chosen],
        allBranches: everyBranch,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {nameLocked && (
        <Alert color="yellow" variant="light" icon={<AppIcon name="lock-keyhole" />}>
          <Text size="xs">
            {nameLockedReason} You can still change the description{locked ? '' : ' and permissions'}.
          </Text>
        </Alert>
      )}

      <TextInput
        label="Role name"
        withAsterisk
        placeholder="Accountant"
        size="sm"
        disabled={nameLocked}
        value={name}
        onChange={(e) => {
          setName(e.currentTarget.value)
          setErrors((x) => ({ ...x, name: undefined }))
        }}
        error={errors.name}
      />

      <Textarea
        label="Description"
        placeholder="What people with this role do"
        size="sm"
        autosize
        minRows={2}
        value={description}
        onChange={(e) => setDescription(e.currentTarget.value)}
      />

      {canAllBranches && !editing && (
        <Checkbox
          label="Create it in every branch instead"
          description="Each branch gets its own copy, which can be changed on its own later. Branches that already have a role with this name are skipped."
          checked={allBranches}
          onChange={(e) => {
            setAllBranches(e.currentTarget.checked)
            setErrors((x) => ({ ...x, name: undefined }))
          }}
        />
      )}

      {asRequest && (
        <Alert color="blue" variant="light" icon={<AppIcon name="hourglass" />}>
          <Text size="xs">
            A new role for your branch is sent to a Head Branch Admin for approval. Once it is approved, open the role
            here to choose what it can do.
          </Text>
        </Alert>
      )}

      {/* the permission grid (not for a request: the role does not exist yet) */}
      <div hidden={asRequest}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Text size="sm" fw={600}>
              Permissions
            </Text>
            <Text size="xs" c="dimmed">
              {chosen.size} selected
            </Text>
          </div>
          {!locked && (
            <div className="flex gap-2">
              <Button type="button" size="compact-xs" variant="default" onClick={() => setChosen(new Set(available))}>
                Select all
              </Button>
              <Button type="button" size="compact-xs" variant="subtle" color="gray" onClick={() => setChosen(new Set())}>
                Clear all
              </Button>
            </div>
          )}
        </div>

        {locked ? (
          <Alert color="gray" variant="light" icon={<AppIcon name="lock-keyhole" />} mb={8}>
            <Text size="xs">Admin is a built-in role that can always open everything, so its permissions cannot be changed.</Text>
          </Alert>
        ) : (
          <Text size="xs" c="dimmed" mb={8}>
            View is needed for anything else, so it is ticked for you. A dash means that action does not exist for the
            area. Pages not listed here (Loans, Cash & Bank, Audit...) are for Admin only for now.
          </Text>
        )}

        <div className="overflow-x-auto">
          <div className="min-w-[620px] rounded-md border border-gray-200">
            <div className={`${GRID} border-b border-gray-100 bg-gray-50 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-gray-500`}>
              <span>Area</span>
              <span className="text-center">All</span>
              {REAL_ACTIONS.map((a) => (
                <span key={a.key} className="text-center">
                  {a.label}
                </span>
              ))}
            </div>

            <div className="max-h-[46vh] overflow-y-auto">
              {sections.map((section) => (
                <div key={section.name}>
                  <div className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50/95 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-600">
                    {section.name}
                  </div>
                  {section.pages.map((page) => {
                    const hint = PERMISSION_GROUPS.find((g) => g.page === page)?.hint
                    const keys = REAL_ACTIONS.map((a) => `${page}:${a.key}`).filter((k) => available.has(k))
                    const ticked = keys.filter((k) => chosen.has(k)).length
                    return (
                      <div key={page} className={`${GRID} border-b border-gray-100 px-3 py-2 last:border-b-0`}>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-gray-800">{groupLabel(page)}</div>
                          {hint && <div className="truncate text-[11px] text-gray-500">{hint}</div>}
                        </div>
                        {/* All: ticked when every action is, a dash-box when only some are */}
                        <div className="flex justify-center">
                          <Checkbox
                            size="xs"
                            aria-label={`All actions for ${groupLabel(page)}`}
                            checked={keys.length > 0 && ticked === keys.length}
                            indeterminate={ticked > 0 && ticked < keys.length}
                            disabled={locked}
                            onChange={() => changeRow(page, ticked < keys.length)}
                          />
                        </div>
                        {REAL_ACTIONS.map((a) => {
                          const key = `${page}:${a.key}`
                          return (
                            <div key={a.key} className="flex justify-center">
                              {available.has(key) ? (
                                <Checkbox
                                  size="xs"
                                  aria-label={`${a.label} ${groupLabel(page)}`}
                                  checked={chosen.has(key)}
                                  disabled={locked}
                                  onChange={(e) => change(page, a.key, e.currentTarget.checked)}
                                />
                              ) : (
                                <span className="text-gray-300">—</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
        {errors.permissions && (
          <Text size="sm" c="red" mt={6}>
            {errors.permissions}
          </Text>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
        <Button size="xs" variant="default" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button size="xs" leftSection={<AppIcon name="check" />} loading={saving} onClick={() => void submit()}>
          {editing ? 'Save' : asRequest ? 'Send request' : 'Create role'}
        </Button>
      </div>
    </div>
  )
}

// #endregion
