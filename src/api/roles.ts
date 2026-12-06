/**
 * ==========================================================================================
 *  ROLES API: the company's roles and their permissions on the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link usePermissionCatalogue}: every permission there is (GET /api/v1/permissions), each with its id
 *   2. {@link useRoleList}: the roles ({@link useCompanyRoles}) with what each may do (GET /roles/{id}/permissions)
 *   3. {@link useRoleMutations}: create, edit (name, description, permissions) and delete a role
 *   4. {@link useMyPermissions}: the signed-in user's own permissions, read again so a role change shows
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
import { roleResponseSchema } from './schemas'
import { useCompanyRoles } from './users'
import { ADMIN_ROLE } from '../pages/company/administration/roles/rolesContext'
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

/** Every role with its permissions (one request per role). */
export function useRoleList() {
  const rolesQuery = useCompanyRoles()
  const apiRoles = rolesQuery.data ?? []

  const grantQueries = useQueries({
    queries: apiRoles.map((r) => ({
      queryKey: [...KEYS.rolePermissions, r.id],
      queryFn: () => rolePermissionsRequest(r.id),
    })),
  })

  const roles: Role[] = apiRoles.map((r, i) => ({
    id: r.id,
    name: r.roleName,
    description: r.description ?? '',
    // Admin always counts as built in, even if its flag is missing
    system: !!r.systemRole || r.roleName === ADMIN_ROLE,
    permissions: (grantQueries[i]?.data ?? []).map(authorityOf),
    created: r.createdAt ? r.createdAt.slice(0, 10) : '',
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

  const create = useMutation({
    mutationFn: async ({ name, description, permissions }: RoleBody) => {
      const role = await api('/api/v1/roles', {
        method: 'POST',
        body: { roleName: name, description },
        schema: roleResponseSchema,
      })
      await savePermissions(role.id, permissions)
    },
    onSuccess: refresh,
  })

  // a built-in role keeps its permissions: only its description is sent
  const update = useMutation({
    mutationFn: async ({ id, name, description, permissions, system }: RoleBody & { id: string; system: boolean }) => {
      await api(`/api/v1/roles/${id}`, {
        method: 'PUT',
        body: system ? { description } : { roleName: name, description },
      })
      if (!system) await savePermissions(id, permissions)
    },
    onSuccess: refresh,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/v1/roles/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  })

  return { create, update, remove, catalogue: catalogue.data ?? [], catalogueReady: !!catalogue.data }
}

// #endregion
