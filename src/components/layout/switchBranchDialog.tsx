/**
 * ==========================================================================================
 *  SWITCH BRANCH DIALOG: asks "Switch to <branch>?" before a Head Branch user steps into a branch
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. Any "switch" button calls branchSwitchAsk.ask (branchScope.ts); {@link useBranchSwitchAsk} opens this pop-up
 *   2. {@link SwitchBranchDialog}: says what changes (this branch's data only, actions recorded under your name,
 *      switch back any time); mounted once in the top bar, so it works from every page
 *   3. Switch: {@link branchScope}.enter, then Finance Overview opens with the branch's figures. Cancel: nothing changes
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useNavigate } from 'react-router-dom'
import { Button, Modal, Text } from '@mantine/core'
import { AppIcon } from '../appIcon'
import { branchScope, branchSwitchAsk, useBranchSwitchAsk } from '../../api/branchScope'

// #region Dialog

/** What switching means, one line each. */
const POINTS = [
  { icon: 'eye', text: "You'll see and work with this branch's data only." },
  { icon: 'user-round', text: 'Everything you do is recorded under your name.' },
  { icon: 'arrow-left-right', text: 'Switch back to Head Branch any time from the top bar.' },
]

/** The confirmation pop-up before switching into a branch. */
export function SwitchBranchDialog() {
  const navigate = useNavigate()
  const asked = useBranchSwitchAsk()

  /** Steps into the branch and opens Finance Overview. */
  const confirm = () => {
    if (!asked) return
    branchScope.enter(asked)
    branchSwitchAsk.clear()
    navigate('/')
  }

  return (
    <Modal
      opened={!!asked}
      onClose={() => branchSwitchAsk.clear()}
      title={
        <Text fw={600}>
          Switch to <span className="text-brand">{asked?.name}</span>?
        </Text>
      }
      centered
      size="md"
    >
      <ul className="space-y-2.5">
        {POINTS.map((p) => (
          <li key={p.text} className="flex items-start gap-2.5">
            <AppIcon name={p.icon} size={16} className="mt-0.5 shrink-0 text-gray-400" />
            <Text size="sm">{p.text}</Text>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="default" onClick={() => branchSwitchAsk.clear()}>
          Cancel
        </Button>
        <Button onClick={confirm}>Switch</Button>
      </div>
    </Modal>
  )
}

// #endregion
