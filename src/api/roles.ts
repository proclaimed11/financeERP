/**
 * ==========================================================================================
 *  ROLES API: the company's roles and their permissions on the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link usePermissionCatalogue}: every permission there is (GET /api/v1/permissions), each with its id
 *   2. {@link useRoleList}: the roles ({@link useCompanyRoles}) with what each may do (GET /roles/{id}/permissions)
 *      and the branch each belongs to ({@link useBranchName})
 *   3. {@link useRoleMutations}: create, edit (name, description, permissions) and delete a role. A branch user's new
 *      role is not made at once: the reply is a request ({@link CreateResult} "requested") for Head Branch to approve
 *      {@link useRoleMutations}.createInAllBranches makes one role, with its permissions, in every branch at once
 *      (POST /roles/all-branches); branches that already have it are skipped, with the reason
 *   4. {@link useRoleRequests}: the branches' new-role requests waiting for a Head Branch Admin ({@link roleRequestInfo}
 *      reads the asked-for name and branch); approve creates the role in that branch, reject closes it.
 *      {@link reviewManyRequests} decides many at once (POST /companies/profile/change-requests/review, up to 100 a
 *      call, each decided on its own so one failure never stops the rest) and reports which failed
 *   5. {@link isRequestDecider} / {@link sentBy}: who may decide requests (Head Branch Admin or Manager, the backend's
 *      default approval chain) and which requests a person sent (the Requests page and its menu item)
 *   6. {@link useMyPermissions}: the signed-in user's own permissions, read again so a role change shows
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
import { useCompanyRoles } from './users'
import { useBranchName } from './branches'
import { useMyChangeRequests } from './companies'
import { changeRequestSchema, type ChangeRequest } from './platform'
import { ADMIN_CODE, MANAGER_CODE } from '../pages/company/administration/roles/rolesContext'
import type { Role } from '../pages/company/administration/roles/rolesData'

// #region Shapes and keys

/** One permission from the backend (PermissionResponse). */
const permissionSchema = z.object({
  id: z.string(),
  page: z.string(),
  action: z.string(),
  description: z.string().nullish(),
  authority: z.string().nullish(),
})
/** One permission, e.g. { page: 'USER_MANAGEMENT', action: 'READ' }. */
export type RealPermission = z.infer<typeof permissionSchema>

/** "USER_MANAGEMENT:READ" for a permission. */
export const authorityOf = (p: RealPermission) => p.authority || `${p.page}:${p.action}`

/** Cache keys (the role list itself is 'company-roles', shared with the Users page). */
const KEYS = {
  roles: ['company-roles'],
  rolePermissions: ['company-role-permissions'],
  catalogue: ['permission-catalogue'],
  mine: ['my-permissions'],
} as const

/** A role's permissions. */
const rolePermissionsRequest = (roleId: string) =>
  api(`/api/v1/roles/${roleId}/permissions`, { schema: z.array(permissionSchema) })

// #endregion

// #region Reading

/** Every permission there is, read once. */
export const usePermissionCatalogue = () =>
  useQuery({
    queryKey: KEYS.catalogue,
    queryFn: () => api('/api/v1/permissions', { schema: z.array(permissionSchema) }),
    staleTime: Infinity,
  })

/** Every role with its permissions (one request per role); with a branch, only that branch's roles. */
export function useRoleList(branchId?: string) {
  const rolesQuery = useCompanyRoles(branchId)
  const apiRoles = rolesQuery.data ?? []
  const branchName = useBranchName(apiRoles.some((r) => !!r.branchId))

  const grantQueries = useQueries({
    queries: apiRoles.map((r) => ({
      queryKey: [...KEYS.rolePermissions, r.id],
      queryFn: () => rolePermissionsRequest(r.id),
    })),
  })

  const roles: Role[] = apiRoles.map((r, i) => ({
    id: r.id,
    name: r.roleName,
    code: r.roleCode ?? null,
    description: r.description ?? '',
    // Admin always counts as built in, even if its flag is missing
    system: !!r.systemRole || r.roleCode === ADMIN_CODE,
    permissions: (grantQueries[i]?.data ?? []).map(authorityOf),
    created: r.createdAt ? r.createdAt.slice(0, 10) : '',
    branchId: r.branchId ?? null,
    branch: branchName(r.branchId),
  }))

  const err = rolesQuery.error ?? grantQueries.find((q) => q.error)?.error ?? null

  return {
    roles,
    loading: rolesQuery.isLoading || grantQueries.some((q) => q.isLoading),
    error: err instanceof Error ? err.message : null,
    refetch: () => {
      void rolesQuery.refetch()
      grantQueries.forEach((q) => void q.refetch())
    },
  }
}

/** The signed-in user's permissions ("PAGE:ACTION"), read again when the window gets focus. */
export const useMyPermissions = (enabled: boolean) =>
  useQuery({
    queryKey: KEYS.mine,
    queryFn: () => api('/api/v1/permissions/my-permissions', { schema: z.array(z.string()) }),
    enabled,
    staleTime: 60_000,
  })

// #endregion

// #region Changing

/** What the role form sends: the name, the description and the chosen "PAGE:ACTION" permissions. */
type RoleBody = { name: string; description: string; permissions: string[] }

/** After New role: "created" (Head Branch), or "requested" (a branch user: waits for Head Branch approval). */
export type CreateResult = 'created' | 'requested'

/** The reply of POST /roles: a role (created), or a change request (changeType set: waiting for approval). */
const createReplySchema = z.object({ id: z.string(), changeType: z.string().nullish() })

/** The reply of POST /roles/all-branches: where the role was made, and where not (and why). */
const allBranchesReplySchema = z.object({
  created: z.array(z.object({ branchId: z.string(), branchName: z.string().nullish(), roleId: z.string().nullish() })).nullish(),
  skipped: z.array(z.object({ branchId: z.string(), branchName: z.string().nullish(), reason: z.string().nullish() })).nullish(),
})

/** Where a role made in every branch was created, and which branches were skipped and why. */
export type AllBranchesResult = { created: string[]; skipped: { branch: string; reason: string }[] }

/** Create, edit and delete; each refreshes the role list afterwards. */
export function useRoleMutations() {
  const client = useQueryClient()
  const catalogue = usePermissionCatalogue()

  const refresh = () => {
    void client.invalidateQueries({ queryKey: KEYS.roles })
    void client.invalidateQueries({ queryKey: KEYS.rolePermissions })
    void client.invalidateQueries({ queryKey: KEYS.mine })
  }

  /** The chosen permissions as the ids the backend expects. */
  const idsFor = (authorities: string[]) =>
    (catalogue.data ?? []).filter((p) => authorities.includes(authorityOf(p))).map((p) => p.id)

  /** Replaces the role's permissions with the chosen ones. */
  const savePermissions = (id: string, authorities: string[]) =>
    api(`/api/v1/roles/${id}/permissions`, { method: 'PUT', body: { permissionIds: idsFor(authorities) } })

  // a branch user gets a request back: no role yet, so no permissions are saved (they are set after approval)
  const create = useMutation({
    mutationFn: async ({ name, description, permissions }: RoleBody): Promise<CreateResult> => {
      const reply = await api('/api/v1/roles', {
        method: 'POST',
        body: { roleName: name, description },
        schema: createReplySchema,
      })
      if (reply.changeType) return 'requested'
      await savePermissions(reply.id, permissions)
      return 'created'
    },
    onSuccess: () => {
      refresh()
      void client.invalidateQueries({ queryKey: REQUESTS_KEY })
    },
  })

  // one role with its permissions in every branch; the reply lists created and skipped branches
  const createInAllBranches = useMutation({
    mutationFn: async ({ name, description, permissions }: RoleBody): Promise<AllBranchesResult> => {
      const reply = await api('/api/v1/roles/all-branches', {
        method: 'POST',
        body: { roleName: name, description, permissionIds: idsFor(permissions) },
        schema: allBranchesReplySchema,
      })
      return {
        created: (reply.created ?? []).map((c) => c.branchName ?? c.branchId),
        skipped: (reply.skipped ?? []).map((s) => ({ branch: s.branchName ?? s.branchId, reason: s.reason ?? 'Skipped' })),
      }
    },
    onSuccess: refresh,
  })

  // a built-in role keeps its name (only its description is sent); only Admin also keeps its permissions
  // (Manager and Accountant permissions can be changed)
  const update = useMutation({
    mutationFn: async ({ id, name, description, permissions, system, code }: RoleBody & { id: string; system: boolean; code: string | null }) => {
      await api(`/api/v1/roles/${id}`, {
        method: 'PUT',
        body: system ? { description } : { roleName: name, description },
      })
      if (code !== ADMIN_CODE) await savePermissions(id, permissions)
    },
    onSuccess: refresh,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/v1/roles/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  })

  return { create, createInAllBranches, update, remove, catalogue: catalogue.data ?? [], catalogueReady: !!catalogue.data }
}

// #endregion

// #region Branch role requests

/** The company's change requests cache key (shared with Company Profile). */
const REQUESTS_KEY = ['companies', 'profile', 'change-requests']

/** Role codes that decide requests: the backend's default approval chain is Manager, then Admin. */
const DECIDER_CODES: string[] = [MANAGER_CODE, ADMIN_CODE]

/** True for a Head Branch Admin or Manager: they decide requests (a branch user never does). */
export const isRequestDecider = (roleCode: string | null | undefined, branchUser: boolean) =>
  !branchUser && DECIDER_CODES.includes(roleCode ?? '')

/** Lower-case, single spaces: so "Jane  Doe" and "jane doe" match. */
const plain = (v: string) => v.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * True when this person sent the request. The backend gives only the sender's name (no id), so the name is compared,
 * with and without the middle name.
 */
export function sentBy(r: ChangeRequest, who: { name: string; firstName: string; middleName: string; lastName: string }) {
  const sender = plain(r.requestedByName ?? '')
  if (!sender) return false
  const names = [who.name, `${who.firstName} ${who.lastName}`, `${who.firstName} ${who.middleName} ${who.lastName}`]
  return names.some((n) => plain(n) === sender)
}

/** What a new-role request asks for, read from its payload (a JSON text). */
export function roleRequestInfo(r: ChangeRequest): { roleName: string; description: string; branchId: string | null } {
  try {
    const p = JSON.parse(r.payload ?? '{}') as Record<string, unknown>
    const text = (v: unknown) => (typeof v === 'string' ? v : '')
    return { roleName: text(p.roleName) || 'New role', description: text(p.description), branchId: text(p.branchId) || null }
  } catch {
    return { roleName: 'New role', description: '', branchId: null }
  }
}

/** The result of deciding many requests: which worked and which failed (with the server's reason). */
export type ManyResult = { done: string[]; failed: { id: string; message: string }[] }

/** The most requests the bulk call takes at once. */
const BULK_MAX = 100

/** The bulk call's answer: which ids were decided, and why the others were not. */
const bulkResultSchema = z.object({
  done: z.array(z.string()).nullish(),
  failed: z.array(z.object({ id: z.string(), message: z.string().nullish() })).nullish(),
})

/**
 * Approves or rejects many requests with the bulk call (100 per call), calling onProgress after each call; a reject
 * needs a reason. The lists refresh once at the end, not after every request.
 */
export async function reviewManyRequests(
  ids: string[],
  action: 'APPROVE' | 'REJECT',
  reason: string | undefined,
  onProgress: (finished: number) => void,
): Promise<ManyResult> {
  const result: ManyResult = { done: [], failed: [] }
  for (let i = 0; i < ids.length; i += BULK_MAX) {
    const chunk = ids.slice(i, i + BULK_MAX)
    try {
      const res = await api('/api/v1/companies/profile/change-requests/review', {
        method: 'POST',
        body: { ids: chunk, action, reason },
        schema: bulkResultSchema,
      })
      result.done.push(...(res.done ?? []))
      result.failed.push(...(res.failed ?? []).map((f) => ({ id: f.id, message: f.message ?? 'Could not be saved' })))
    } catch (err) {
      // the whole call was refused (e.g. no reason to reject): every id in it failed for that reason
      const message = err instanceof Error ? err.message : 'Could not be saved'
      result.failed.push(...chunk.map((id) => ({ id, message })))
    }
    onProgress(Math.min(i + BULK_MAX, ids.length))
  }
  return result
}

/** The branches' new-role requests still waiting, and approve / reject for a Head Branch Admin. */
export function useRoleRequests() {
  const client = useQueryClient()
  const { data = [], isLoading } = useMyChangeRequests()
  // newest first, so a capped preview shows the latest ones
  const pending = data
    .filter((r) => r.changeType === 'ROLE_UPDATE' && r.status === 'PENDING')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

  // approving makes the role, so the role lists refresh too
  const review = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'APPROVE' | 'REJECT'; reason?: string }) =>
      api<ChangeRequest>(`/api/v1/companies/profile/change-requests/${id}/review`, {
        method: 'POST',
        body: { action, reason },
        schema: changeRequestSchema,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: REQUESTS_KEY })
      void client.invalidateQueries({ queryKey: KEYS.roles })
      void client.invalidateQueries({ queryKey: KEYS.rolePermissions })
    },
  })

  /** After many decisions: the requests and role lists load again, once. */
  const refreshAll = () => {
    void client.invalidateQueries({ queryKey: REQUESTS_KEY })
    void client.invalidateQueries({ queryKey: KEYS.roles })
    void client.invalidateQueries({ queryKey: KEYS.rolePermissions })
  }

  return { pending, loading: isLoading, review, refreshAll }
}

// #endregion
