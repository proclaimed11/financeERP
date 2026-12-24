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
 *   3. Switch: the server switches the session ({@link useBranchSwitcher}); the pop-up stays open with a spinner until
 *      it answers, then the branch's overview opens. On failure a red toast says why. Cancel: nothing changes
 *   4. {@link BranchSwitchWatcher}: mounted once at the app root; while a switch runs it covers the screen with the
 *      page loader's tile grid and the steps ({@link STEPS}: session, permissions, data, opening the page), ticking
 *      each off as it finishes. It ends the switch a moment after the new page's address is on screen (until then
 *      the page guards wait, never showing the 403 page)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Loader, Modal, Text } from '@mantine/core'
import { AppIcon } from '../appIcon'
import {
  branchSwitchAsk,
  endBranchSwitch,
  useBranchSwitchAsk,
  useBranchSwitcher,
  useBranchSwitching,
  type BranchSwitchStep,
} from '../../api/branchScope'
import { HEAD_OFFICE } from '../../api/branches'

// #region Dialog

/** What switching means, one line each. */
const POINTS = [
  { icon: 'eye', text: "You'll see and work with this branch's data only, with that branch's permissions for your role." },
  { icon: 'user-round', text: 'Everything you do is recorded under your name.' },
  { icon: 'arrow-left-right', text: 'Switch back to Head Branch any time from the top bar.' },
]

/** The confirmation pop-up before switching into a branch. */
export function SwitchBranchDialog() {
  const asked = useBranchSwitchAsk()
  const { go, busy } = useBranchSwitcher()

  /** Switches into the branch; the pop-up closes once the server has done it. */
  const confirm = async () => {
    if (!asked) return
    if (await go(asked)) branchSwitchAsk.clear()
  }

  return (
    <Modal
      opened={!!asked}
      onClose={() => !busy && branchSwitchAsk.clear()}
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
        <Button variant="default" disabled={busy} onClick={() => branchSwitchAsk.clear()}>
          Cancel
        </Button>
        <Button loading={busy} onClick={() => void confirm()}>
          Switch
        </Button>
      </div>
    </Modal>
  )
}

// #endregion

// #region Loader

/** How long the loader stays after the new page is on screen, so the last step can be read (and it covers the page loader). */
const SETTLE_MS = 600

/** The page names the switch can open. */
const PAGE_NAME: Record<string, string> = {
  '/branch-overview': 'Branch Dashboard',
  '/company-overview': 'Company Dashboard',
  '/accounting-overview': 'Accounting Dashboard',
}

/** The steps of a switch, in order, with their words ({place} = the branch, or Head Branch). */
const STEPS: { key: BranchSwitchStep; text: (place: string, page: string) => string }[] = [
  { key: 'session', text: () => 'Switching your session' },
  { key: 'profile', text: (place) => `Loading ${place} permissions` },
  { key: 'data', text: (place) => `Loading ${place} data` },
  { key: 'open', text: (_, page) => `Opening ${page}` },
]

/** Tiles of the page loader's grid, lit corner to corner. */
const TILES = Array.from({ length: 9 }, (_, i) => Math.floor(i / 3) + (i % 3))

/**
 * While a branch switch runs: a full-screen loader (the page loader's tile grid) with the steps, each ticked off as it
 * finishes. Ends the switch a moment after the new page is on screen. Mounted once at the app root.
 */
export function BranchSwitchWatcher() {
  const switching = useBranchSwitching()
  const { pathname } = useLocation()
  useEffect(() => {
    if (!switching?.navigated || pathname !== switching.to) return
    const timer = setTimeout(endBranchSwitch, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [switching, pathname])

  if (!switching) return null
  const place = switching.branch ?? HEAD_OFFICE
  const page = PAGE_NAME[switching.to] ?? 'the page'
  const current = STEPS.findIndex((s) => s.key === switching.step)
  return (
    <div role="status" aria-live="polite" className="route-loader fixed inset-0 z-[1001] flex items-center justify-center px-4">
      <div className="route-loader__content">
        <div className="route-loader__grid" aria-hidden="true">
          {TILES.map((diagonal, i) => (
            <span key={i} style={{ animationDelay: `${diagonal * 110}ms` }} />
          ))}
        </div>
        <Text fw={600} size="md" ta="center" mt={4}>
          {switching.branch ? (
            <>
              Switching to <span className="text-brand">{switching.branch}</span>
            </>
          ) : (
            <>
              Switching back to <span className="text-brand">{HEAD_OFFICE}</span>
            </>
          )}
        </Text>
        <ul className="w-[min(18rem,85vw)] space-y-2">
          {STEPS.map((s, i) => {
            const done = i < current
            const now = i === current
            return (
              <li
                key={s.key}
                className={`flex items-center gap-2.5 text-sm ${done || now ? 'text-slate-700' : 'text-slate-400'}`}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  {done ? (
                    <AppIcon name="circle-check" size={16} className="text-brand" />
                  ) : now ? (
                    <Loader size={14} />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  )}
                </span>
                <span className={now ? 'font-medium' : ''}>{s.text(place, page)}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

// #endregion
