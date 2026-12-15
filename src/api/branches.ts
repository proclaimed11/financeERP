/**
 * ==========================================================================================
 *  BRANCHES API: the company's branches (head office adds, edits and deletes them)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link branchSchema}: checks one branch the server sends back
 *   2. {@link useBranches}: reads the company's branches (GET /companies/profile/branches); a branch user gets only
 *      their own branch
 *   3. {@link useBranchName}: turns a role's branchId into the branch name ("Head Branch" when there is none)
 *   4. {@link useBranchMutations}: adds, edits and deletes a branch. A new branch comes with 3 roles (Admin, Manager,
 *      Accountant) and deleting one removes them, so the role lists refresh too
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
import { messageResponseSchema } from './schemas'

// #region Shape

/** One branch (BranchResponse). branchId looks like the company id plus a number, e.g. ALE9876543211. */
export const branchSchema = z.object({
  branchId: z.string(),
  branchName: z.string(),
  region: z.string().nullish(),
  district: z.string().nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
})
/** One branch. */
export type Branch = z.infer<typeof branchSchema>

/** What the branch form sends; district may be left empty. */
export type BranchBody = { branchName: string; region: string; district?: string }

/** Where branches live on the server. */
const BASE = '/api/v1/companies/profile/branches'

/** What a role or user without a branch belongs to. */
export const HEAD_OFFICE = 'Head Branch'

/** The cache key of the branch list. */
export const BRANCHES_KEY = ['companies', 'profile', 'branches']

// #endregion

// #region Reading

/** The company's branches (needs COMPANY_PROFILE:READ). */
export const useBranches = (enabled = true) =>
  useQuery({
    queryKey: BRANCHES_KEY,
    queryFn: () => api<Branch[]>(BASE, { schema: z.array(branchSchema) }),
    enabled,
    retry: false,
  })

/** A function giving a branch's name for its id: "Head Branch" for none; reads branches only when enabled. */
export function useBranchName(enabled: boolean) {
  const { data } = useBranches(enabled)
  return (id?: string | null) => (!id ? HEAD_OFFICE : (data?.find((b) => b.branchId === id)?.branchName ?? id))
}

// #endregion

// #region Changing

/** Add, edit and delete a branch (needs COMPANY_PROFILE:UPDATE); each refreshes branches and roles. */
export function useBranchMutations() {
  const qc = useQueryClient()

  // a branch's roles are made and removed with it, so the role lists refresh as well
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: BRANCHES_KEY })
    void qc.invalidateQueries({ queryKey: ['company-roles'] })
  }

  const create = useMutation({
    mutationFn: (body: BranchBody) => api<Branch>(BASE, { method: 'POST', body, schema: branchSchema }),
    onSuccess: refresh,
  })

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: BranchBody }) =>
      api<Branch>(`${BASE}/${id}`, { method: 'PUT', body, schema: branchSchema }),
    onSuccess: refresh,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api(`${BASE}/${id}`, { method: 'DELETE', schema: messageResponseSchema.partial() }),
    onSuccess: refresh,
  })

  return { create, update, remove }
}

// #endregion
