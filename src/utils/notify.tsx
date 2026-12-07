/**
 * ==========================================================================================
 *  NOTIFY: the pop-up messages (toasts) the app shows after an action, all in one look
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. A page calls {@link notifySuccess}, {@link notifyInfo} or {@link notifyError} after an action
 *   2. {@link show}: picks the colour, icon and title for that kind and hands it to Mantine
 *   3. Mantine draws the toast at the top right and closes it after 5 seconds (set in appThemeProvider.tsx)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { notifications } from '@mantine/notifications'
import { AppIcon } from '../components/appIcon'

// #region Toast kinds

/** The three kinds of toast: done, for your information, and failed. */
type Kind = 'success' | 'info' | 'error'

/** The colour, icon and default title of each kind. */
const LOOK: Record<Kind, { color: string; icon: string; title: string }> = {
  success: { color: 'green', icon: 'circle-check', title: 'Done' },
  info: { color: 'blue', icon: 'info', title: 'Note' },
  error: { color: 'red', icon: 'circle-x', title: 'Something went wrong' },
}

/** Shows one toast of the given kind. */
function show(kind: Kind, message: string, title?: string) {
  const look = LOOK[kind]
  notifications.show({
    color: look.color,
    title: title ?? look.title,
    message,
    icon: <AppIcon name={look.icon} size={16} />,
  })
}

// #endregion

// #region What pages call

/** A green toast: the action worked (e.g. "Account 1001 was created."). */
export const notifySuccess = (message: string, title?: string) => show('success', message, title)

/** A blue toast: something worth knowing (e.g. "Account 1001 was deleted."). */
export const notifyInfo = (message: string, title?: string) => show('info', message, title)

/** A red toast: the action failed. */
export const notifyError = (message: string, title?: string) => show('error', message, title)

// #endregion
