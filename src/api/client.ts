import type { ZodType } from 'zod'
import { tokenStore } from './token'
import { mockRequest } from '../mock/server'

// TEMPLATE MODE: there is no backend. Every request is answered by the in-browser demo backend in
// src/mock/server.ts (data from src/mock/seed.ts, reset on page refresh). To connect a real API again,
// replace the mockRequest call in api() below with a fetch to your server.

// one error type for everything: business failures, Spring errors, network errors and 401
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// set by the app so a 401 can sign the user out and show the session expired page
let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  onUnauthorized = fn
}

type RequestOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  /** query string values, empty ones are skipped */
  params?: Record<string, string | number | boolean | null | undefined>
  /** checks the shape of the response, see src/api/schemas.ts */
  schema?: ZodType<T>
  /** true for the public endpoints (login, forgot password...), they never carry a token */
  public?: boolean
}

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

export async function api<T = unknown>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const { method = 'GET', body, params, schema } = options

  // the demo backend answers like the real API did: a status and a JSON body
  const res = await mockRequest({
    method,
    url: buildUrl(path, params),
    body: body === undefined || body instanceof FormData ? undefined : body,
    token: options.public ? null : tokenStore.get(),
    isPublic: !!options.public,
  })

  // the session ended: sign out, except on the public pages where a 401 is just a wrong answer
  if (res.status === 401 && !options.public) {
    onUnauthorized?.()
    throw new ApiError('Unauthorized or session expired', 401)
  }

  const data = res.body
  const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null

  // the API reports business failures as { success: false, message }, sometimes with HTTP 200
  if (obj && obj.success === false) {
    throw new ApiError(String(obj.message ?? 'Something went wrong'), res.status)
  }

  if (res.status < 200 || res.status >= 300) {
    const message = (obj && typeof obj.message === 'string' && obj.message) || `Request failed (${res.status})`
    throw new ApiError(message, res.status)
  }

  return schema ? schema.parse(data) : (data as T)
}