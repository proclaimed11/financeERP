/**
 * ==========================================================================================
 *  TOKEN STORE: keeps the sign-in tokens in this browser (the access token and the refresh token)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link tokenStore}.set: at sign-in, saves both tokens and marks when this sign-in began
 *   2. {@link tokenStore}.get: every API call reads the access token from here
 *   3. {@link tokenStore}.renew: when the access token runs out, the new pair replaces the old one
 *      (the sign-in time stays, so the 12-hour limit still counts from the real sign-in)
 *   4. {@link tokenStore}.clear: at sign-out, forgets everything
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

// #region Storage keys

/** The short-lived token sent with every call. */
const TOKEN_KEY = 'pt_token'
/** The long-lived token used only to get a new access token. */
const REFRESH_KEY = 'pt_refresh'
/** When this sign-in began. */
const STARTED_KEY = 'pt_session_started'

/** Reads a key; null when storage is blocked. */
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Writes a key; ignored when storage is blocked (the session then lasts until the page is refreshed). */
const write = (key: string, value: string | null) => {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // storage blocked
  }
}

// #endregion

// #region Token store

/** The sign-in tokens of this browser. */
export const tokenStore = {
  /** The access token, or null when signed out. */
  get(): string | null {
    return read(TOKEN_KEY)
  },
  /** The refresh token, or null (e.g. a session from before refresh existed). */
  getRefresh(): string | null {
    return read(REFRESH_KEY)
  },
  /** Saves a new sign-in: both tokens, and the moment it began. */
  set(token: string, refreshToken?: string | null) {
    write(TOKEN_KEY, token)
    write(REFRESH_KEY, refreshToken ?? null)
    write(STARTED_KEY, String(Date.now()))
  },
  /** Swaps in a renewed pair, keeping the sign-in time (keeps the old refresh token if no new one came back). */
  renew(token: string, refreshToken?: string | null) {
    write(TOKEN_KEY, token)
    if (refreshToken) write(REFRESH_KEY, refreshToken)
  },
  /** Forgets the session. */
  clear() {
    write(TOKEN_KEY, null)
    write(REFRESH_KEY, null)
    write(STARTED_KEY, null)
  },
  /** When this sign-in began; the 12 hour limit counts from here. */
  startedAt(): number | null {
    const n = Number(read(STARTED_KEY))
    return n > 0 ? n : null
  },
}

// #endregion
