/**
 * ==========================================================================================
 *  APPROVAL HIERARCHY DIALOGS: add / edit a level of an approval chain, and confirm a removal
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link LevelDialog}: a level's name, the Head Branch role that approves it, and (money actions) the amount it
 *      starts from
 *   2. {@link ConfirmDialog}: "are you sure", with a red button for removals
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Button, Modal, NumberInput, Select, Text, TextInput } from '@mantine/core'

// #region Level

/** What the level dialog sends back. */
export type LevelInput = { levelName: string; requiredRole: string; minAmount: number | null }

/** Add or edit one level. */
export function LevelDialog({
  opened,
  start,
  roleNames,
  money,
  saving = false,
  note,
  fixedName,
  onClose,
  onSave,
}: {
  opened: boolean
  /** filled when editing */
  start?: LevelInput
  /** the Head Branch roles that can approve */
  roleNames: string[]
  /** the action is about money: the level can start from an amount */
  money: boolean
  saving?: boolean
  /** an extra line under the fields (e.g. "this goes to the platform admin for approval") */
  note?: string
  /** a fixed level name (the live hierarchy stores only roles): the name field is hidden */
  fixedName?: string
  onClose: () => void
  onSave: (input: LevelInput) => void
}) {
  const [levelName, setLevelName] = useState(fixedName ?? start?.levelName ?? '')
  const [role, setRole] = useState<string | null>(start?.requiredRole ?? null)
  const [minAmount, setMinAmount] = useState<number | ''>(start?.minAmount ?? '')
  const [tried, setTried] = useState(false)
  const ready = !!levelName.trim() && !!role

  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={600}>{start ? 'Edit level' : 'Add level'}</Text>} centered>
      <div className="space-y-3">
        {!fixedName && (
          <TextInput
            label="Level name"
            placeholder="e.g. Manager check"
            value={levelName}
            onChange={(e) => setLevelName(e.currentTarget.value)}
            error={tried && !levelName.trim() ? 'Give the level a name' : null}
            data-autofocus
          />
        )}
        <Select
          label="Approved by"
          placeholder="Pick a role"
          data={roleNames}
          value={role}
          onChange={setRole}
          searchable
          nothingFoundMessage="No role matches"
          error={tried && !role ? 'Pick the role that approves this level' : null}
          comboboxProps={{ withinPortal: true }}
        />
        {money && (
          <NumberInput
            label="Only from this amount (TZS)"
            description="Leave empty to ask this level every time"
            placeholder="e.g. 10,000,000"
            thousandSeparator=","
            min={0}
            value={minAmount}
            onChange={(v) => setMinAmount(typeof v === 'number' ? v : '')}
          />
        )}
        {note && (
          <Text size="xs" c="dimmed">
            {note}
          </Text>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button
          loading={saving}
          onClick={() => {
            setTried(true)
            if (ready)
              onSave({
                levelName: levelName.trim(),
                requiredRole: role as string,
                minAmount: minAmount === '' ? null : minAmount,
              })
          }}
        >
          {start ? 'Save' : 'Add level'}
        </Button>
      </div>
    </Modal>
  )
}

// #endregion

// #region Confirm

/** "Are you sure?": the confirm button is red for removals. */
export function ConfirmDialog({
  opened,
  title,
  message,
  confirmLabel,
  danger = false,
  saving = false,
  onClose,
  onConfirm,
}: {
  opened: boolean
  title: string
  message: string
  confirmLabel: string
  danger?: boolean
  saving?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={600}>{title}</Text>} centered>
      <Text size="sm">{message}</Text>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button color={danger ? 'red' : undefined} loading={saving} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}

// #endregion
