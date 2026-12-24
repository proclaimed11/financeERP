/**
 * ==========================================================================================
 *  APPROVAL CHAINS API: which actions can need approval, and who approves each one in what order
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link useApprovalActions}: the fixed list of actions, grouped module → section → action
 *      (GET /companies/profile/approval-actions)
 *   2. {@link useActionChains}: the chains the company has set (GET /companies/profile/approval-hierarchies); an
 *      action that is not listed needs no approval (platform actions: straight to the platform admin)
 *   3. {@link useSaveChain}: replaces one action's whole chain (PUT /companies/profile/approval-hierarchies/{action},
 *      Head Admin only). Company-only actions apply at once (200); platform actions wait for the platform admin (202)
 *   4. {@link ChainLevelBody}: one level as it is sent: exactly one of roleCode, customRoleName or platform, plus where
 *      (the request's own branch or head office) and, on money actions, the amount it starts from
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'

// #region Shapes

/** Where a level's approver sits: the request's own branch, head office, or the platform admin. */
export const whereSchema = z.enum(['SAME_BRANCH', 'HEAD_BRANCH', 'PLATFORM'])
/** Where a level's approver sits. */
export type ChainWhere = z.infer<typeof whereSchema>

/** One action that can need approval (from approval-actions). */
export const approvalActionSchema = z.object({
  module: z.string(),
  moduleLabel: z.string(),
  section: z.string(),
  sectionLabel: z.string(),
  action: z.string(),
  actionLabel: z.string(),
  platformApproval: z.boolean(),
  money: z.boolean(),
})
/** One action that can need approval. */
export type ApprovalAction = z.infer<typeof approvalActionSchema>

/** One level of a saved chain. */
export const chainLevelSchema = z.object({
  levelNo: z.number(),
  levelName: z.string().nullish(),
  roleCode: z.string().nullish(),
  customRoleName: z.string().nullish(),
  where: z.string().nullish(),
  minAmount: z.number().nullish(),
  platform: z.boolean().nullish(),
  branchId: z.string().nullish(),
  branchName: z.string().nullish(),
  label: z.string().nullish(),
})
/** One level of a saved chain. */
export type ChainLevel = z.infer<typeof chainLevelSchema>

/** One action's saved chain; pending = a change to it waits for the platform admin. */
export const actionChainSchema = z.object({
  action: z.string(),
  needsApproval: z.boolean(),
  pending: z.boolean().nullish(),
  levels: z.array(chainLevelSchema),
})
/** One action's saved chain. */
export type ActionChain = z.infer<typeof actionChainSchema>

/** One level as it is sent. */
export type ChainLevelBody = {
  levelName: string
  roleCode?: string
  customRoleName?: string
  platform?: boolean
  where?: Exclude<ChainWhere, 'PLATFORM'>
  minAmount: number | null
  branchId?: string
}

/** What a save sends: the whole chain of one action. */
export type SaveChainBody = { action: string; needsApproval: boolean; levels: ChainLevelBody[] }

// #endregion

// #region Reads

/** The cache keys: actions never change; chains change on save. */
const KEYS = { actions: ['approval-chains', 'actions'] as const, chains: ['approval-chains', 'chains'] as const }

/** The fixed list of actions, module → section → action. */
export const useApprovalActions = () =>
  useQuery({
    queryKey: KEYS.actions,
    queryFn: () =>
      api<ApprovalAction[]>('/api/v1/companies/profile/approval-actions', { schema: z.array(approvalActionSchema) }),
    staleTime: Infinity,
  })

/** The chains the company has set; an action not listed needs no approval. */
export const useActionChains = () =>
  useQuery({
    queryKey: KEYS.chains,
    queryFn: () =>
      api<ActionChain[]>('/api/v1/companies/profile/approval-hierarchies', { schema: z.array(actionChainSchema) }),
  })

// #endregion

// #region Save

/** Replaces one action's chain; says whether it applied at once or waits for the platform admin. */
export function useSaveChain() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ action, ...body }: SaveChainBody) => {
      const res = await api<{ status?: unknown; changeType?: unknown }>(
        `/api/v1/companies/profile/approval-hierarchies/${encodeURIComponent(action)}`,
        { method: 'PUT', body },
      )
      // a 202 sends back a change request (it has a changeType); a 200 sends back the chain itself
      return { waiting: !!res && typeof res === 'object' && 'changeType' in res }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEYS.chains })
      // a platform action's change shows up as a request
      void qc.invalidateQueries({ queryKey: ['companies', 'profile', 'change-requests'] })
    },
  })
}

// #endregion
