/**
 * ==========================================================================================
 *  API CLIENT: sends every API call, to the real backend (/api/v1/...) or the demo backend
 * ==========================================================================================
 *
 * How a call flows, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RequestOptions}: the caller describes the call (method, body, params...)
 *   2. {@link api}: receives the call
 *   3. {@link isRealApi}: decides real backend or demo backend
 *   4. {@link realRequest}: sends it to the real backend (a file download, `blob: true`, comes back as a Blob)
 *   5. {@link buildUrl}: adds the query string to the path; a Head Branch user working in a branch also sends
 *      X-Branch-Id ({@link branchScope})
 *   6. {@link messageFrom}: on failure, turns the server's reply into a readable message; {@link checked}: a reply
 *      with an unexpected shape becomes a plain message (the technical details go to the browser console)
 *   7. {@link refreshSession}: when the access token has run out (401/403), gets a new one with the refresh token
 *      and sends the call once more, so the user is not signed out in the middle of their work
 *   8. {@link ApiError}: the error thrown back to the caller
 *   9. {@link setUnauthorizedHandler}: when the session cannot be renewed, signs the user out
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ZodType } from 'zod'
import { tokenStore } from './token'
import { branchScope } from './branchScope'
import { mockRequest } from '../mock/server'

// #region Shared: error type, session handler, options, URL builder

/** The error api() throws: a user-safe `message` and the HTTP `status` (0 = server unreachable). */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Signs the user out when the session ends (set by src/auth/authContext.tsx). */
let onUnauthorized: (() => void) | null = null

/** Sets the "session ended" handler. */
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

/** Options for api(); all optional. */
type RequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  params?: Record<string, string | number | boolean | null | undefined>
  schema?: ZodType<T>
  /** true = no-login endpoint: no token sent, no sign-out on 401/403 */
  public?: boolean
  /** true = a 403 here is an expected answer (e.g. "are you a platform admin?"), so no token renewal is tried */
  expect403?: boolean
  /** true = the reply is a file (logo, certificate), returned as a Blob instead of JSON */
  blob?: boolean
}

/** Adds the query string to a path, skipping empty values. */
function buildUrl(path: string, params?: RequestOptions<unknown>['params']) {
  const url = path
  if (!params) return url
  const query = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') query.set(k, String(v))
  })
  const text = query.toString()
  return text ? `${url}?${text}` : url
}

// #endregion

// #region Real backend (/api/v1/...), see "FINANCE ERP BACKEND API.md"

const REAL_API_PREFIX = '/api/v1/'

/** true = real backend, false = demo backend */
export const isRealApi = (path: string) => path.startsWith(REAL_API_PREFIX)

/** Readable message from a backend error reply. */
function messageFrom(data: unknown, status: number): string {
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  if (obj && typeof obj.message === 'string' && obj.message) return obj.message
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.'
  if (status >= 500) return 'The server had a problem. Please try again.'
  return (obj && typeof obj.error === 'string' && obj.error) || `Request failed (${status})`
}

/** Checks a reply's shape; when it is not what the page expects, throws a plain message instead of the raw details. */
function checked<T>(schema: ZodType<T> | undefined, data: unknown, path: string): T {
  if (!schema) return data as T
  const result = schema.safeParse(data)
  if (result.success) return result.data
  console.error(`Unexpected reply from ${path}`, result.error.issues)
  throw new ApiError('The server sent an unexpected reply. Please refresh the page and try again.', 200)
}

/** What a renewal attempt ended with: a new token, a refused refresh token, or no way to try (none saved / offline). */
type RefreshResult = 'renewed' | 'rejected' | 'unavailable'

/** The renewal in progress, so calls that fail together share one renewal instead of each starting their own. */
let refreshing: Promise<RefreshResult> | null = null

/** Gets a new access token with the saved refresh token (POST /api/v1/auth/refresh). */
function refreshSession(): Promise<RefreshResult> {
  refreshing ??= (async (): Promise<RefreshResult> => {
    const refreshToken = tokenStore.getRefresh()
    if (!refreshToken) return 'unavailable'
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return res.status >= 500 ? 'unavailable' : 'rejected'
      const data = (await res.json()) as { accessToken?: string; refreshToken?: string }
      // signed out while the renewal was on its way: do not bring the session back
      if (!data.accessToken || !tokenStore.get()) return 'rejected'
      tokenStore.renew(data.accessToken, data.refreshToken)
      return 'renewed'
    } catch {
      return 'unavailable'
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/**
 * Sends one request to the real backend. When the token has run out it renews it and tries once more; it signs
 * out on a 401 that cannot be renewed, or a 403 whose refresh token was refused (a 401/403 after a renewal is the
 * endpoint's real answer, such as "not allowed" or "current password is incorrect").
 */
async function realRequest<T>(path: string, options: RequestOptions<T>, retried = false): Promise<T> {
  const { method = 'GET', body, params, schema } = options
  const token = options.public ? null : tokenStore.get()
  // the branch a Head Branch user stepped into: the server answers as that branch
  const branch = token ? branchScope.get() : null
  const isForm = body instanceof FormData

  let res: Response
  try {
    res = await fetch(buildUrl(path, params), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(branch ? { 'X-Branch-Id': branch.id } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }

  // a file download that worked: hand back the file itself (errors below still read the JSON message)
  if (options.blob && res.ok) return (await res.blob()) as T

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!options.public && token && !retried && (res.status === 401 || (res.status === 403 && !options.expect403))) {
    const renewal = await refreshSession()
    if (renewal === 'renewed') return realRequest(path, options, true)
    if (res.status === 401 || renewal === 'rejected') {
      onUnauthorized?.()
      throw new ApiError(messageFrom(data, res.status) || 'Unauthorized or session expired', res.status)
    }
  }

  // after a successful renewal the token is fresh, so a 401 now is the endpoint's own answer (e.g. "current password
  // is incorrect"), not an ended session: it is shown to the user instead of signing them out
  if (!options.public && !retried && (res.status === 401 || (res.status === 403 && !token))) {
    onUnauthorized?.()
    throw new ApiError(messageFrom(data, res.status) || 'Unauthorized or session expired', res.status)
  }

  if (!res.ok) throw new ApiError(messageFrom(data, res.status), res.status)

  return checked(schema, data, path)
}

// #endregion

// #region api(): used by every file in src/api

/** Makes an API call: "/api/v1/..." to the real backend, anything else to the demo backend. */
export async function api<T = unknown>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  if (isRealApi(path)) return realRequest(path, options)

  // ---- demo backend ----
  const { method = 'GET', body, params, schema } = options

  const res = await mockRequest({
    method,
    url: buildUrl(path, params),
    body: body === undefined || body instanceof FormData ? undefined : body,
    token: options.public ? null : tokenStore.get(),
    isPublic: !!options.public,
  })

  if (res.status === 401 && !options.public) {
    onUnauthorized?.()
    throw new ApiError('Unauthorized or session expired', 401)
  }

  const data = res.body
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null

  if (obj && obj.success === false) {
    throw new ApiError(String(obj.message ?? 'Something went wrong'), res.status)
  }

  if (res.status < 200 || res.status >= 300) {
    const message = (obj && typeof obj.message === 'string' && obj.message) || `Request failed (${res.status})`
    throw new ApiError(message, res.status)
  }

  return checked(schema, data, path)
}

// #endregion
