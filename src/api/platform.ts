/**
 * ==========================================================================================
 *  PLATFORM API: what the platform admin (master dashboard) reads and changes, real backend
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link platformKeys}: names for the cached lists, so a change refreshes them
 *   2. {@link usePlatformCompanies} / {@link usePlatformCompany}: all companies, or one company
 *   3. {@link usePlatformCompanyUsers}: one company's users
 *   4. {@link useSetApproval}: approve or reject a company (it can then sign in, or not)
 *   5. {@link useSetCompanyStatus}: switch a company on (ACTIVE) or off (DISABLED)
 *   6. {@link useSetUserActive}: switch one user on or off
 *   7. {@link platformUsersRequest}: every user on the platform (used to find the admin's own name)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
import { companyProfileSchema, type CompanyProfile } from './companies'
import { userResponseSchema, type UserResponse } from './schemas'

// #region Cache names

const BASE = '/api/v1/platform'

/** Names for the cached data. */
const platformKeys = {
  companies: ['platform', 'companies'] as const,
  company: (id: string) => ['platform', 'companies', id] as const,
  companyUsers: (id: string) => ['platform', 'companies', id, 'users'] as const,
}

// #endregion

// #region Reading

/** Every user on the platform; probe = only checking access (a 403 just means "not a platform admin"). */
export const platformUsersRequest = (probe = false) =>
  api<UserResponse[]>(`${BASE}/users`, { schema: z.array(userResponseSchema), expect403: probe })

/** All companies. */
export const usePlatformCompanies = () =>
  useQuery({
    queryKey: platformKeys.companies,
    queryFn: () => api<CompanyProfile[]>(`${BASE}/companies`, { schema: z.array(companyProfileSchema) }),
  })

/** One company. */
export const usePlatformCompany = (id: string) =>
  useQuery({
    queryKey: platformKeys.company(id),
    queryFn: () => api<CompanyProfile>(`${BASE}/companies/${id}`, { schema: companyProfileSchema }),
    enabled: !!id,
  })

/** One company's users. */
export const usePlatformCompanyUsers = (id: string) =>
  useQuery({
    queryKey: platformKeys.companyUsers(id),
    queryFn: () => api<UserResponse[]>(`${BASE}/companies/${id}/users`, { schema: z.array(userResponseSchema) }),
    enabled: !!id,
  })

// #endregion

// #region Changing

/** After a company change: refresh the list and that company. */
function useRefreshCompany() {
  const qc = useQueryClient()
  return (company: CompanyProfile) => {
    qc.setQueryData(platformKeys.company(company.id), company)
    void qc.invalidateQueries({ queryKey: platformKeys.companies })
  }
}

/** Approve or reject a company; a reason is optional (max 500 characters). */
export function useSetApproval() {
  const refresh = useRefreshCompany()
  return useMutation({
    mutationFn: (v: { id: string; status: 'APPROVED' | 'REJECTED'; reason?: string }) =>
      api<CompanyProfile>(`${BASE}/companies/${v.id}/approval`, {
        method: 'PATCH',
        body: { status: v.status, ...(v.reason ? { reason: v.reason } : {}) },
        schema: companyProfileSchema,
      }),
    onSuccess: refresh,
  })
}

/** Switch a company on or off; DISABLED signs all its users out. */
export function useSetCompanyStatus() {
  const refresh = useRefreshCompany()
  return useMutation({
    mutationFn: (v: { id: string; status: 'ACTIVE' | 'DISABLED' }) =>
      api<CompanyProfile>(`${BASE}/companies/${v.id}/status`, {
        method: 'PATCH',
        body: { status: v.status },
        schema: companyProfileSchema,
      }),
    onSuccess: refresh,
  })
}

/** Switch one user on or off; off signs them out. */
export function useSetUserActive(companyId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { userId: string; active: boolean }) =>
      api<UserResponse>(`${BASE}/users/${v.userId}/status`, {
        method: 'PATCH',
        body: { active: v.active },
        schema: userResponseSchema,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: platformKeys.companyUsers(companyId) }),
  })
}

// #endregion
