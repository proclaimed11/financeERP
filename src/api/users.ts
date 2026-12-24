/**
 * ==========================================================================================
 *  USERS API: the company's staff accounts on the real backend, plus the old demo users list
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link useCompanyUsers}: reads the company's users (GET /api/v1/users); with a branch, only that branch's
 *      (?branchId=, the v4 view filter for Head Branch users; the server ignores it for a branch user)
 *   2. {@link useCompanyRoles}: reads the roles a user can be given (GET /api/v1/roles), also with an optional branch
 *   3. {@link toCompanyUser}: turns one server user into what the Users page shows (with its branch, or Head Branch)
 *   4. {@link useCompanyUserMutations}: invite, edit, change role, activate / deactivate, resend the invitation.
 *      A role change (v5) usually waits for approval: {@link RoleChangeResult} says if it was sent or applied
 *   5. Demo section ({@link useApiUsers}, {@link toUser}, {@link useUserNames}): number-id sample users still
 *      used by the demo pages (audit, loans, applicants, roles, approval hierarchy) until they move to the real API
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
import {
  messageResponseSchema,
  roleResponseSchema,
  userResponseSchema,
  type RoleResponse,
  type UserResponse,
} from './schemas'
import { HEAD_OFFICE } from './branches'
import { changeRequestSchema, type ChangeRequest } from './platform'
import type { CompanyUser, User } from '../pages/company/administration/users/usersData'
import { formatUserName } from '../utils/userName'

// #region Real backend (/api/v1/users)

/** Cache keys for the real users and roles. */
const KEYS = { users: ['company-users'], roles: ['company-roles'] } as const

/** The company's users, or one branch's when branchId is given. Needs USER_MANAGEMENT:READ. */
export const useCompanyUsers = (branchId?: string) =>
  useQuery({
    queryKey: [...KEYS.users, branchId ?? 'all'],
    queryFn: () =>
      api<UserResponse[]>('/api/v1/users', { params: { branchId }, schema: z.array(userResponseSchema) }),
  })

/** The company's roles (or one branch's when branchId is given), for the role picker. */
export const useCompanyRoles = (branchId?: string) =>
  useQuery({
    queryKey: [...KEYS.roles, branchId ?? 'all'],
    queryFn: () =>
      api<RoleResponse[]>('/api/v1/roles', { params: { branchId }, schema: z.array(roleResponseSchema) }),
  })

/** One server user as the Users page shows it. */
export function toCompanyUser(u: UserResponse): CompanyUser {
  const firstName = u.firstName ?? ''
  const middleName = u.middleName ?? ''
  const lastName = u.lastName ?? ''
  return {
    id: u.id,
    name: formatUserName({ firstName, middleName, lastName }, u.email),
    firstName,
    middleName,
    lastName,
    email: u.email,
    phone: u.phoneNumber ?? '',
    position: u.companyPosition ?? '',
    country: u.country ?? '',
    region: u.region ?? '',
    district: u.district ?? '',
    roleId: u.roleId ?? null,
    role: u.roleName ?? null,
    roleCode: u.roleCode ?? null,
    branchId: u.branchId ?? null,
    branch: u.branchId ? (u.branchName ?? u.branchId) : HEAD_OFFICE,
    active: u.active ?? true,
    verified: u.verified ?? false,
    created: u.createdAt ? u.createdAt.slice(0, 10) : '',
  }
}

/** The details typed in the New / Edit user form (the role is sent separately when editing). */
export type CompanyUserDetails = {
  firstName: string
  middleName: string
  lastName: string
  email: string
  phoneNumber: string
  companyPosition: string
  country: string
  region: string
  district: string
}

/** Leaves out empty optional fields, so a new user is not saved with blank strings. */
const withoutBlanks = (body: Record<string, string>) =>
  Object.fromEntries(Object.entries(body).filter(([, v]) => v !== ''))

/** What a role change did: sent for approval (202, the request) or applied at once (200). */
export type RoleChangeResult = { applied: true } | { applied: false; request: ChangeRequest }

/** Every change to a user; each one refreshes the list afterwards. */
export function useCompanyUserMutations() {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: KEYS.users })
  const one = { schema: userResponseSchema }

  // a new user gets an invitation email to set their own password
  const create = useMutation({
    mutationFn: (v: CompanyUserDetails & { roleId: string }) =>
      api<UserResponse>('/api/v1/users', { method: 'POST', body: withoutBlanks(v), ...one }),
    onSuccess: refresh,
  })

  // name, contact and location; the whole set is sent so a cleared field is cleared on the server too
  const update = useMutation({
    mutationFn: (v: { id: string; details: CompanyUserDetails }) =>
      api<UserResponse>(`/api/v1/users/${v.id}`, { method: 'PUT', body: v.details, ...one }),
    onSuccess: refresh,
  })

  // usually sent for approval (202 change request); applied at once (200 user) when no one else can approve
  const setRole = useMutation({
    mutationFn: async (v: { id: string; roleId: string; reason?: string }): Promise<RoleChangeResult> => {
      const reply = await api<unknown>(`/api/v1/users/${v.id}/role`, {
        method: 'PATCH',
        body: { roleId: v.roleId, reason: v.reason || undefined },
      })
      const request = changeRequestSchema.safeParse(reply)
      return request.success && request.data.changeType ? { applied: false, request: request.data } : { applied: true }
    },
    onSuccess: () => {
      void refresh()
      void client.invalidateQueries({ queryKey: ['companies', 'profile', 'change-requests'] })
    },
  })

  // inactive users cannot sign in; their history stays
  const setActive = useMutation({
    mutationFn: (v: { id: string; active: boolean }) =>
      api<UserResponse>(`/api/v1/users/${v.id}/status`, { method: 'PATCH', body: { active: v.active }, ...one }),
    onSuccess: refresh,
  })

  // emails the invitation again, for a user who has not set their password yet
  const resendInvitation = useMutation({
    mutationFn: (id: string) =>
      api(`/api/v1/users/${id}/resend-invitation`, { method: 'POST', schema: messageResponseSchema.partial() }),
  })

  return { create, update, setRole, setActive, resendInvitation }
}

// #endregion

// #region Demo backend (number-id sample users, still used by the demo pages)

/** Reads an object safely. */
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
/** Reads a string safely. */
const str = (v: unknown) => (typeof v === 'string' ? v : '')
/** Reads a number safely. */
const num = (v: unknown) => (typeof v === 'number' ? v : null)
/** Reads a true / false safely. */
const bool = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback)
/** A plain array, or one wrapped in { data }. */
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : Array.isArray(rec(v).data) ? (rec(v).data as unknown[]) : [])
/** The date part of a date-time like 2026-09-30T11:04:21. */
const day = (v: unknown) => {
  const s = str(v)
  return s ? s.slice(0, 10) : null
}

/** A demo role. */
export type ApiRole = {
  id: number
  name: string
  description: string
  isActive: boolean
  /** a built-in role (today only Admin), it cannot be renamed or deleted */
  isSystem: boolean
  created: string
}

/** One demo role row as the pages use it. */
const toRole = (raw: unknown): ApiRole => {
  const r = rec(raw)
  return {
    id: num(r.id) ?? 0,
    name: str(r.name),
    description: str(r.description),
    isActive: bool(r.isActive ?? r.active, true),
    isSystem: bool(r.isSys ?? r.is_sys ?? r.sys ?? r.system),
    created: day(r.createdAt) ?? '',
  }
}

/** The demo roles (Roles page, approval hierarchy). */
export const useApiRoles = () =>
  useQuery({
    queryKey: ['roles'],
    queryFn: async () => asList(await api<unknown>('/api/roles')).map(toRole),
  })

/** One demo user row as the demo pages use it. */
export function toUser(raw: unknown, roles: ApiRole[]): User {
  const r = rec(raw)
  const roleObj = rec(r.role)
  const roleId = num(r.roleId) ?? num(r.role_id) ?? num(roleObj.id)
  const firstName = str(r.firstName ?? r.first_name)
  const middleName = str(r.middleName ?? r.middle_name)
  const lastName = str(r.lastName ?? r.last_name)

  return {
    id: num(r.id) ?? 0,
    firstName,
    middleName,
    lastName,
    name: formatUserName({ firstName, middleName, lastName }, 'Unknown'),
    username: str(r.username),
    email: str(r.email),
    phone: str(r.phone),
    role: str(roleObj.name) || roles.find((x) => x.id === roleId)?.name || null,
    roleId,
    active: bool(r.isActive ?? r.active, true),
    twoFactor: bool(r.isTwoFactorEnabled ?? r.twoFactorEnabled),
    lastLogin: day(r.lastLoginAt),
    created: day(r.createdAt) ?? '',
  }
}

/** The demo users list. */
export const useApiUsers = () =>
  useQuery({
    queryKey: ['users'],
    queryFn: async () => asList(await api<unknown>('/api/users')),
  })

/** Demo user id to display name, so demo pages can show who did something. */
export function useUserNames() {
  const { data } = useApiUsers()
  return useMemo(() => {
    const map = new Map<number, string>()
    for (const raw of data ?? []) {
      const u = toUser(raw, [])
      if (u.id) map.set(u.id, u.name !== 'Unknown' ? u.name : u.username)
    }
    return map
  }, [data])
}

// #endregion
