/**
 * ==========================================================================================
 *  CONFIRM DIALOGS: the shared "Are you sure?" box, and the signed-contract upload box
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ContractConfirmDialog}: asks "Are you sure?" before an action (used on many pages, not only loans)
 *   2. {@link isNegative}: a negative action (Delete, Deactivate, Remove...) always gets a red confirm button
 *   3. {@link SignedContractDialog}: uploads the signed copy of a loan contract
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../../components/appIcon'
import { useState } from 'react'
import { Alert, Button, FileInput, Modal, Text } from '@mantine/core'

// #region Confirm dialog

/** Words that mark a negative action: its confirm button must be red. */
const NEGATIVE = /\b(delete|remove|deactivate|disable|reject|revoke|cancel|suspend|terminate|write off|discard|sign out)\b/i

/** True when the button text names a negative action, e.g. "Delete role" or "Deactivate". */
const isNegative = (label: string) => NEGATIVE.test(label)

/** What the confirm dialog needs. */
type ConfirmProps = {
  opened: boolean
  title: string
  message: string
  confirmLabel: string
  /** force a red (true) or normal (false) button; left out, negative labels are red on their own */
  danger?: boolean
  onClose: () => void
  onConfirm: () => void
}

/** "Are you sure?" with Cancel and a confirm button (red for negative actions). */
export function ContractConfirmDialog({
  opened,
  title,
  message,
  confirmLabel,
  danger = isNegative(confirmLabel),
  onClose,
  onConfirm,
}: ConfirmProps) {
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered>
      <div className="space-y-4">
        <Text size="sm">{message}</Text>
        <div className="flex justify-end gap-2">
          <Button size="xs" variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button size="xs" color={danger ? 'red' : undefined} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// #endregion

// #region Signed contract upload

/** What the signed-contract upload needs. */
type SignedProps = {
  opened: boolean
  contractNo: string
  onClose: () => void
  onUploaded: (file: File) => void
}

/** Uploads the signed copy of a loan contract. */
export function SignedContractDialog({ opened, contractNo, onClose, onUploaded }: SignedProps) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string>()

  const close = () => {
    setFile(null)
    setError(undefined)
    onClose()
  }

  const upload = () => {
    if (!file) {
      setError('Choose the signed contract to upload')
      return
    }
    // TODO: call POST /api/loan-origination/contracts/{contractId}/sign as multipart/form-data (part: file)
    onUploaded(file)
    close()
  }

  return (
    <Modal opened={opened} onClose={close} title="Upload signed contract" centered>
      <div className="space-y-4">
        <Text size="sm">
          Upload the copy the borrower printed, signed and returned for contract{' '}
          <span className="font-medium">{contractNo}</span>.
        </Text>

        <FileInput
          label="Signed contract"
          placeholder="Upload PDF or image"
          size="sm"
          accept="application/pdf,image/*"
          clearable
          leftSection={<AppIcon name="upload" />}
          value={file}
          onChange={(f) => {
            setFile(f)
            setError(undefined)
          }}
          error={error}
        />

        <Alert color="blue" variant="light" icon={<AppIcon name="info" />}>
          <Text size="sm">
            The contract will be marked as signed and the application moves to the next step, where the
            loan can be created.
          </Text>
        </Alert>

        <div className="flex justify-end gap-2">
          <Button size="xs" variant="default" onClick={close}>
            Cancel
          </Button>
          <Button
            size="xs"
            leftSection={<AppIcon name="upload" />}
            onClick={upload}
          >
            Upload
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// #endregion
