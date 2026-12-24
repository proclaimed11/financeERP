/**
 * ==========================================================================================
 *  AUTH CONTEXT: who is signed in, and the sign-in / sign-out actions (real backend)
 * ==========================================================================================
 *
 * How signing in works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link AuthProvider}: wraps the app and keeps the session
 *   2. login: email + password; if two-factor is on, it returns {@link LoginResult} "two-factor"
 *      and the code page calls verifyTwoFactor
 *   3. {@link startSession}: saves the token, then {@link fetchMe} reads the user's own details (GET /auth/me):
 *      name, role, company, branch (none = head office), two-factor and whether they are the platform admin
 *   4. Fallback for an older server without /auth/me: "PLATFORM:ADMIN" in the permissions or the platform users
 *      list opening ({@link probePlatformAdmin}), and the name / role found by email in the users list
 *      ({@link loadProfile}); the email is shown as the name when neither is allowed
 *   5. logout: tells the server, then clears everything; logoutAll does the same for every device
 *   6. switchBranch: a Head Branch user switches the session into a branch (or back with null); the user's branch
 *      fields are read again and every screen's data and permissions reload for that branch. Other open tabs share
 *      the same server session, so they follow too: they hear the saved user change and reload ({@link sameBranch})
 *   7. {@link useAuth}: how pages read all of this
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { setUnauthorizedHandler } from '../api/client'
import { tokenStore } from '../api/token'
import {
  companyUsersRequest,
  loginRequest,
  logoutAllRequest,
  logoutRequest,
  meRequest,
  myBranchRequest,
  switchBranchRequest,
  verifyTwoFactorRequest,
  type MeResponse,
} from '../api/auth'
import { platformUsersRequest } from '../api/platform'
import type { LoginResponse, Permission } from '../api/schemas'
import { SAMPLE_PAGES_USER_ID } from '../mock/server'
import { setCurrentUser } from './currentUser'
import { markSessionStart } from './sessionClock'
import { queryClient } from '../api/queryClient'
import { formatUserName } from '../utils/userName'

// #region Types

/** The permission that marks a platform admin (master dashboard). */
const PLATFORM_ADMIN_PERMISSION = 'PLATFORM:ADMIN'
/** Shown under a platform admin's name instead of a company role (there is only one platform admin). */
const PLATFORM_ADMIN_LABEL = 'Platform Admin'
/** Where the signed-in user is saved in the browser. */
const USER_KEY = 'pt_user'

/** The signed-in user. */
export type AuthUser = {
  /** the sample pages' stand-in user id (numbers), until those pages use the real API */
  id: number
  /** the real user id (uuid); empty until the users list is read */
  userId: string
  /** shown where the app used to show a username: the email */
  username: string
  firstName: string
  middleName: string
  lastName: string
  /** "First M. Last", or the email when the name is not known */
  name: string
  email: string
  phone: string
  /** role name from the server, e.g. "Admin" */
  role: string | null
  /** v5 fixed role code: ADMIN / MANAGER / ACCOUNTANT (null = custom role or not known yet); safer than the name */
  roleCode: string | null
  /** COMPANY or INDIVIDUAL; null = not known yet */
  businessType: string | null
  /** the user's company name (from /auth/me), shown in the top bar; empty when not known */
  companyName: string
  /** the branch the user works in now (their own, or the one they switched into); null = head office, every branch */
  branchId: string | null
  branchName: string | null
  /** the branch a Head Branch user switched into; null when not switched (their branchId is then their own) */
  activeBranchId: string | null
  activeBranchName: string | null
  /** sample-page permissions; empty for now (real permissions are mapped in a later step) */
  permissions: Permission[]
  /** the real "PAGE:ACTION" permissions from the login reply */
  authorities: string[]
  /** true = platform admin: sees only the master dashboard */
  isPlatformAdmin: boolean
  twoFactor: boolean
}

/** A sign-in either finishes, or needs the emailed code first. */
export type LoginResult = { status: 'signed-in' } | { status: 'two-factor'; email: string; message: string }

/** What useAuth() gives the pages. */
type AuthContextValue = {
  isAuthenticated: boolean
  user: AuthUser | null
  login: (email: string, password: string) => Promise<LoginResult>
  verifyTwoFactor: (email: string, code: string) => Promise<void>
  /** turns two-factor on or off for the signed-in user (demo for now), returns the message */
  /** remembers that two-factor was turned on or off (the calls themselves are in twoFactorDialog.tsx) */
  markTwoFactor: (enabled: boolean) => void
  logout: () => void
  /** signs out on every device; fails (and keeps this session) when the server could not do it */
  logoutAll: () => Promise<void>
  /** switches into a branch (Head Branch users), or back to Head Branch with null; fails with the server's message.
   *  onStep says when it moves on: "profile" (reading the user's branch and role), "data" (reloading every screen) */
  switchBranch: (branchId: string | null, onStep?: (step: 'profile' | 'data') => void) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// #endregion

// #region Saved user

/** Reads the saved user; a session saved by the old demo sign-in (no authorities) is dropped. */
function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<AuthUser>
    if (!Array.isArray(saved.authorities) || !saved.email) return null
    return {
      id: SAMPLE_PAGES_USER_ID,
      userId: saved.userId ?? '',
      username: saved.email,
      firstName: saved.firstName ?? '',
      middleName: saved.middleName ?? '',
      lastName: saved.lastName ?? '',
      name: saved.name || saved.email,
      email: saved.email,
      phone: saved.phone ?? '',
      role: saved.role ?? null,
      roleCode: saved.roleCode ?? null,
      businessType: saved.businessType ?? null,
      companyName: saved.companyName ?? '',
      branchId: saved.branchId ?? null,
      branchName: saved.branchName ?? null,
      activeBranchId: saved.activeBranchId ?? null,
      activeBranchName: saved.activeBranchName ?? null,
      permissions: [],
      authorities: saved.authorities,
      isPlatformAdmin: saved.isPlatformAdmin ?? false,
      twoFactor: saved.twoFactor ?? false,
    }
  } catch {
    return null
  }
}

/** True when two saved users are in the same branch (own or switched). */
const sameBranch = (a: AuthUser | null, b: AuthUser | null) =>
  a?.branchId === b?.branchId && a?.activeBranchId === b?.activeBranchId

/** Saves the user in the browser so a refresh keeps the session. */
const storeUser = (u: AuthUser) => localStorage.setItem(USER_KEY, JSON.stringify(u))

// #endregion

// #region Provider

/** Keeps the session and gives the sign-in actions to the app. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [user, setUser] = useState<AuthUser | null>(loadUser)
  const [token, setToken] = useState<string | null>(() => (loadUser() ? tokenStore.get() : null))

  // the pages stamp actions with this name, keep it in step with the signed-in user
  setCurrentUser(user?.name ?? 'User')

  /** Forgets the session in this browser. */
  const clear = () => {
    tokenStore.clear()
    localStorage.removeItem(USER_KEY)
    queryClient.clear() // the next user must not see this user's cached data
    setToken(null)
    setUser(null)
  }

  // a 401 from a protected call ends the session and shows the session expired page
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!tokenStore.get()) return
      clear()
      navigate('/session-expired', { replace: true })
    })
    return () => setUnauthorizedHandler(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate])

  /** Saves and shows the user. */
  const saveUser = (next: AuthUser) => {
    storeUser(next)
    setUser(next)
  }

  /** Reads the user's own details (GET /auth/me) and branch (GET /users/me); null when the server does not have it or the call fails. */
  const fetchMe = async (): Promise<MeResponse | null> => {
    try {
      // the branch comes from GET /users/me; when that fails the user is treated as head office
      const [me, branch] = await Promise.all([meRequest(), myBranchRequest().catch(() => null)])
      return {
        ...me,
        roleCode: branch?.roleCode ?? me.roleCode ?? null,
        businessType: branch?.businessType ?? me.businessType ?? null,
        branchId: branch?.branchId ?? null,
        branchName: branch?.branchName ?? null,
        activeBranchId: branch?.activeBranchId ?? null,
        activeBranchName: branch?.activeBranchName ?? null,
      }
    } catch {
      return null
    }
  }

  /** Puts the /auth/me details on the saved user (the same user only, in case they signed out meanwhile). */
  const applyMe = (me: MeResponse, email: string) => {
    const current = loadUser()
    if (!current || current.email.toLowerCase() !== email.toLowerCase()) return
    const isPlatformAdmin = me.platformAdmin ?? current.isPlatformAdmin
    const parts = { firstName: me.firstName ?? '', middleName: me.middleName ?? '', lastName: me.lastName ?? '' }
    saveUser({
      ...current,
      ...parts,
      userId: me.id ?? current.userId,
      name: formatUserName(parts, current.email),
      phone: me.phoneNumber ?? current.phone,
      role: isPlatformAdmin ? PLATFORM_ADMIN_LABEL : (me.roleName ?? current.role),
      roleCode: isPlatformAdmin ? null : (me.roleCode ?? current.roleCode),
      businessType: me.businessType ?? current.businessType,
      companyName: me.companyBusinessName ?? current.companyName,
      branchId: me.branchId ?? null,
      branchName: me.branchId ? (me.branchName ?? me.branchId) : null,
      activeBranchId: me.activeBranchId ?? null,
      activeBranchName: me.activeBranchId ? (me.activeBranchName ?? me.activeBranchId) : null,
      isPlatformAdmin,
      twoFactor: me.twoFaEnabled ?? current.twoFactor,
    })
  }

  /** Fallback: finds the user's name, phone and role by email in the users list; keeps what we have on failure. */
  const loadProfile = async (email: string, isPlatformAdmin: boolean) => {
    try {
      const list = isPlatformAdmin ? await platformUsersRequest() : await companyUsersRequest()
      const me = list.find((u) => u.email.toLowerCase() === email.toLowerCase())
      const current = loadUser()
      if (!me || !current || current.email.toLowerCase() !== email.toLowerCase()) return
      const parts = { firstName: me.firstName ?? '', middleName: me.middleName ?? '', lastName: me.lastName ?? '' }
      saveUser({
        ...current,
        ...parts,
        userId: me.id,
        name: formatUserName(parts, current.email),
        phone: me.phoneNumber ?? current.phone,
        role: isPlatformAdmin ? PLATFORM_ADMIN_LABEL : (me.roleName ?? current.role),
      })
    } catch {
      // not allowed to read the users list (or offline): the email stays as the name
    }
  }

  /** True when the platform-only users list opens for this token (the login reply may not list PLATFORM:ADMIN). */
  const probePlatformAdmin = async () => {
    try {
      await platformUsersRequest(true)
      return true
    } catch {
      return false
    }
  }

  // the user shown in this tab, for the listener below
  const shown = useRef(user)
  useEffect(() => {
    shown.current = user
  }, [user])

  // another tab switched branch (the server session is shared): show the same branch here and reload its data
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== USER_KEY) return
      const next = loadUser()
      const prev = shown.current
      if (!next || !prev || next.email !== prev.email || sameBranch(prev, next)) return
      setUser(next)
      void queryClient.resetQueries()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // after a refresh, read the details again; this also finds out early when the token is no longer valid
  useEffect(() => {
    const saved = loadUser()
    if (saved && tokenStore.get()) {
      void (async () => {
        const me = await fetchMe()
        if (me) return applyMe(me, saved.email)
        const isPlatformAdmin = saved.isPlatformAdmin || (await probePlatformAdmin())
        if (isPlatformAdmin && !saved.isPlatformAdmin) saveUser({ ...saved, isPlatformAdmin, role: PLATFORM_ADMIN_LABEL })
        await loadProfile(saved.email, isPlatformAdmin)
      })()
    } else if (!saved) tokenStore.clear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Saves the token and builds the user from the login reply (plain and 2FA sign-in both end here). */
  const startSession = async (res: LoginResponse, email: string, twoFactor: boolean) => {
    if (!res.accessToken) throw new Error('The server did not return a session token.')
    markSessionStart()
    // stored first so the platform check below is sent with the token; the app only switches once it is done
    tokenStore.set(res.accessToken, res.refreshToken)

    const authorities = res.permissions ?? []
    // the user's own details first, so the app opens on the right home (platform or company) straight away
    const me = await fetchMe()
    const isPlatformAdmin =
      me?.platformAdmin ?? (authorities.includes(PLATFORM_ADMIN_PERMISSION) || (await probePlatformAdmin()))
    setToken(res.accessToken)
    saveUser({
      id: SAMPLE_PAGES_USER_ID,
      userId: '',
      username: email,
      firstName: '',
      middleName: '',
      lastName: '',
      name: email,
      email,
      phone: '',
      role: isPlatformAdmin ? PLATFORM_ADMIN_LABEL : null,
      roleCode: null,
      businessType: null,
      companyName: '',
      branchId: null,
      branchName: null,
      activeBranchId: null,
      activeBranchName: null,
      permissions: [],
      authorities,
      isPlatformAdmin,
      twoFactor,
    })
    if (me) applyMe(me, email)
    else void loadProfile(email, isPlatformAdmin)
  }

  /** Signs in; returns "two-factor" when a code was emailed first. */
  const login = async (email: string, password: string): Promise<LoginResult> => {
    const cleanEmail = email.trim()
    const res = await loginRequest(cleanEmail, password)
    if (res.twoFaRequired) {
      return { status: 'two-factor', email: cleanEmail, message: `A 6-digit code was sent to ${cleanEmail}.` }
    }
    await startSession(res, cleanEmail, false)
    return { status: 'signed-in' }
  }

  /** Finishes a two-factor sign-in with the emailed code. */
  const verifyTwoFactor = async (email: string, code: string) => {
    const res = await verifyTwoFactorRequest(email, code)
    await startSession(res, email, true)
  }

  /** Remembers that two-factor is now on or off for this user. */
  const markTwoFactor = (enabled: boolean) => {
    const current = loadUser()
    if (current) saveUser({ ...current, twoFactor: enabled })
  }

  /** Tells the server to end the session, then forgets it here. */
  const logout = () => {
    // fire the request first, it reads the token as it starts
    if (tokenStore.get()) logoutRequest().catch(() => {})
    clear()
  }

  /** Switches the session into a branch (or back with null), reads the user's branch again, and reloads every screen. */
  const switchBranch = async (branchId: string | null, onStep?: (step: 'profile' | 'data') => void) => {
    const current = loadUser()
    const res = await switchBranchRequest(branchId)
    onStep?.('profile')
    const me = current ? await fetchMe() : null
    if (me && current) applyMe(me, current.email)
    else if (current) {
      // the details could not be read again: use the switch reply
      saveUser({
        ...current,
        branchId: res.branchId ?? null,
        branchName: res.branchId ? (res.branchName ?? res.branchId) : null,
        activeBranchId: res.activeBranchId ?? null,
        activeBranchName: res.activeBranchId ? (res.activeBranchName ?? res.activeBranchId) : null,
      })
    }
    // the old branch's data and permissions must not show: drop them and load the new ones
    onStep?.('data')
    await queryClient.resetQueries()
  }

  /** Asks the server to end every session of this user, then forgets this one too. */
  const logoutAll = async () => {
    await logoutAllRequest()
    clear()
  }

  return (
    <AuthContext.Provider
      value={{ isAuthenticated: !!token && !!user, user, login, verifyTwoFactor, markTwoFactor, logout, logoutAll, switchBranch }}
    >
      {children}
    </AuthContext.Provider>
  )
}

/** Reads the signed-in user and the sign-in actions. */
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

// #endregion
