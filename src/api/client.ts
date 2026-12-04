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
 *   4. {@link realRequest}: sends it to the real backend
 *   5. {@link buildUrl}: adds the query string to the path
 *   6. {@link messageFrom}: on failure, turns the server's reply into a readable message
 *   7. {@link ApiError}: the error thrown back to the caller
 *   8. {@link setUnauthorizedHandler}: on 401/403, signs the user out
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ZodType } from 'zod'
import { tokenStore } from './token'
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

/** Sends one request to the real backend. Signs out on 401, or 403 without a token. */
async function realRequest<T>(path: string, options: RequestOptions<T>): Promise<T> {
  const { method = 'GET', body, params, schema } = options
  const token = options.public ? null : tokenStore.get()
  const isForm = body instanceof FormData

  let res: Response
  try {
    res = await fetch(buildUrl(path, params), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0)
  }

  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!options.public && (res.status === 401 || (res.status === 403 && !token))) {
    onUnauthorized?.()
    throw new ApiError(messageFrom(data, res.status) || 'Unauthorized or session expired', res.status)
  }

  if (!res.ok) throw new ApiError(messageFrom(data, res.status), res.status)

  return schema ? schema.parse(data) : (data as T)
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

  return schema ? schema.parse(data) : (data as T)
}

// #endregion
