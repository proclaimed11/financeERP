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
 *   8. {@link usePlatformChangeRequests}: the companies' change requests waiting for the platform admin
 *      ({@link ChangeRequest}: company details edit, new certificate, business type, account deletion...)
 *   9. {@link useReviewChangeRequest}: approve (the server then applies the change) or reject, with a reason
 *  10. {@link usePlatformCompanyFile}: downloads any company's current logo or certificate, to check it
 *  11. {@link usePlatformSubscriptions}: every company's plan ({@link PlatformSubscription}); a PENDING one is a plan
 *      change waiting for approval: {@link useSetSubscriptionStatus} approves / rejects it,
 *      {@link useSetSubscriptionPayment} marks it paid / unpaid
 *  12. {@link useSubscriptionCosts} / {@link useSubscriptionCostMutations}: each plan's prices and user limit
 *  13. {@link useChangeRequestCertificate}: the NEW certificate attached to a change request, to check it before
 *      approving (404 = no file attached)
 *  14. {@link stageRole} / {@link isMyStep}: which role a company approval step belongs to. The backend names steps by
 *      position (MANAGER = step 1, ADMIN = step 2), so the role comes from the company's chain: with ["Admin"],
 *      step 1 belongs to the Admin
 *  15. Step-based requests (v5: role change, branch transfer, step-configured chains) carry their own
 *      {@link ApprovalStep} list: {@link waitingStep} is the one deciding now, {@link isStepBased} tells them apart,
 *      {@link roleChangeInfo} reads who a role change is about, and its from → to ({@link RoleSide}: role and branch)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError, api } from './client'
import { companyProfileSchema, type CompanyProfile } from './companies'
import { userResponseSchema, type UserResponse } from './schemas'
import { subscriptionSchema } from './subscriptions'

// #region Cache names

const BASE = '/api/v1/platform'

/** Names for the cached data. */
const platformKeys = {
  companies: ['platform', 'companies'] as const,
  company: (id: string) => ['platform', 'companies', id] as const,
  companyUsers: (id: string) => ['platform', 'companies', id, 'users'] as const,
  changeRequests: ['platform', 'change-requests'] as const,
  subscriptions: ['platform', 'subscriptions'] as const,
  costs: ['platform', 'subscription-costs'] as const,
}

// #endregion

// #region Change requests: shape

/**
 * A company's request that waits for approval (GET /platform/change-requests). Every field but id may be missing,
 * so a reply with fewer fields still shows. changeType: PROFILE_UPDATE, CERTIFICATE, BUSINESS_TYPE,
 * ACCOUNT_DEACTIVATION, ROLE_UPDATE, APPROVAL_HIERARCHY, USER_ROLE_CHANGE, USER_BRANCH_MOVE. status: PENDING, APPROVED, REJECTED.
 * approvalStage: MANAGER / ADMIN (still inside the company) or PLATFORM (waiting for the platform admin).
 */
export const changeRequestSchema = z.object({
  id: z.string(),
  companyId: z.string().nullish(),
  companyName: z.string().nullish(),
  changeType: z.string().nullish(),
  newBusinessType: z.string().nullish(),
  hasNewCertificate: z.boolean().nullish(),
  status: z.string().nullish(),
  approvalStage: z.string().nullish(),
  requestedByName: z.string().nullish(),
  reviewedByName: z.string().nullish(),
  reviewedAt: z.string().nullish(),
  rejectionReason: z.string().nullish(),
  /** the proposed change as JSON text (company details edit, role change, approval chain); null otherwise */
  payload: z.string().nullish(),
  createdAt: z.string().nullish(),
  /** the user a role change or transfer is about (null on other types) */
  targetUserId: z.string().nullish(),
  targetUserName: z.string().nullish(),
  /** step-based requests: the stepNo deciding now, and every step in order */
  currentStep: z.number().nullish(),
  steps: z
    .array(
      z.object({
        stepNo: z.number().nullish(),
        label: z.string().nullish(),
        roleCode: z.string().nullish(),
        branchId: z.string().nullish(),
        branchName: z.string().nullish(),
        platform: z.boolean().nullish(),
        /** WAITING (deciding now), PENDING (later), APPROVED, REJECTED, SKIPPED */
        status: z.string().nullish(),
        skipReason: z.string().nullish(),
        reviewerName: z.string().nullish(),
        decidedAt: z.string().nullish(),
      }),
    )
    .nullish(),
  /** every decision so far, oldest first (skipped steps leave no entry) */
  reviews: z
    .array(
      z.object({
        stage: z.string().nullish(),
        action: z.string().nullish(),
        reviewerName: z.string().nullish(),
        reason: z.string().nullish(),
        at: z.string().nullish(),
      }),
    )
    .nullish(),
})
/** One change request. */
export type ChangeRequest = z.infer<typeof changeRequestSchema>

/** One approver step of a step-based request. */
export type ApprovalStep = NonNullable<ChangeRequest['steps']>[number]

/** The two role-change request types (same place, or another place). */
export const ROLE_CHANGE_TYPES = ['USER_ROLE_CHANGE', 'USER_BRANCH_MOVE']

/** True for a request that carries its own step list. */
export const isStepBased = (r: ChangeRequest) => (r.steps?.length ?? 0) > 0

/** The step deciding now, or null. */
export const waitingStep = (r: ChangeRequest): ApprovalStep | null =>
  r.steps?.find((s) => s.status === 'WAITING') ?? r.steps?.find((s) => s.stepNo === r.currentStep) ?? null

/** One side of a role change: the role, and the branch (null = Head Branch). */
export type RoleSide = { roleId: string | null; roleName: string | null; branchName: string | null }

/**
 * Who a role change is about, and its from → to. The server sends them in the payload
 * ({ userName, from: { roleId, roleName, branchName }, to: {...}, reason }); the v5 doc still says null, so it is read loosely.
 */
export function roleChangeInfo(r: ChangeRequest): {
  userName: string
  roleId: string | null
  reason: string | null
  from: RoleSide | null
  to: RoleSide | null
} {
  let data: Record<string, unknown> = {}
  try {
    data = r.payload ? (JSON.parse(r.payload) as Record<string, unknown>) : {}
  } catch {
    data = {}
  }
  const text = (...keys: string[]) => {
    for (const k of keys) if (typeof data[k] === 'string' && data[k]) return data[k] as string
    return null
  }
  const side = (key: string): RoleSide | null => {
    const v = data[key]
    if (!v || typeof v !== 'object') return null
    const o = v as Record<string, unknown>
    const str = (k: string) => (typeof o[k] === 'string' && o[k] ? (o[k] as string) : null)
    return { roleId: str('roleId'), roleName: str('roleName'), branchName: str('branchName') }
  }
  const to = side('to')
  return {
    userName: r.targetUserName ?? text('userName', 'targetUserName') ?? 'A user',
    roleId: to?.roleId ?? text('roleId', 'newRoleId', 'toRoleId'),
    reason: text('reason'),
    from: side('from'),
    to,
  }
}

/** True for a request to switch the account off (older requests still carry the old name ACCOUNT_DELETION). */
export const isDeactivation = (type?: string | null) => type === 'ACCOUNT_DEACTIVATION' || type === 'ACCOUNT_DELETION'

// #endregion

// #region Approval steps

/** The chain a company uses until it sets its own (the backend default). */
export const DEFAULT_CHAIN = ['Manager', 'Admin']

/** The role a company step belongs to (MANAGER = step 1, ADMIN = step 2 of the chain); null = the platform admin. */
export function stageRole(r: ChangeRequest, chain?: string[] | null, stage = r.approvalStage): string | null {
  // a step-based request names its own waiting step
  if (isStepBased(r)) {
    const step = waitingStep(r)
    return !step || step.platform ? null : (step.label ?? null)
  }
  const s = (stage ?? 'PLATFORM').toUpperCase()
  if (s === 'PLATFORM') return null
  if (r.changeType === 'ROLE_UPDATE') return 'Admin'
  const i = s === 'MANAGER' ? 0 : 1
  return (chain ?? DEFAULT_CHAIN)[i] ?? DEFAULT_CHAIN[i]
}

/** True when the request waits for a step held by this Head Branch user's role. */
export function isMyStep(
  r: ChangeRequest,
  chain: string[] | null | undefined,
  user: { role?: string | null; branchId?: string | null } | null | undefined,
): boolean {
  const role = stageRole(r, chain)
  return !!role && !!user && !user.branchId && (user.role ?? '').trim().toLowerCase() === role.trim().toLowerCase()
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

/** A company's current logo or registration certificate as a file, or null when none is stored (404). */
export const usePlatformCompanyFile = (companyId: string, kind: 'logo' | 'certificate', enabled = true) =>
  useQuery({
    queryKey: [...platformKeys.company(companyId), 'file', kind],
    queryFn: async () => {
      try {
        return await api<Blob>(`${BASE}/companies/${companyId}/${kind}`, { blob: true })
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }
    },
    enabled: enabled && !!companyId,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

/** The new certificate attached to a change request; null when the request has none (404). */
export const useChangeRequestCertificate = (requestId: string, enabled = true) =>
  useQuery({
    queryKey: [...platformKeys.changeRequests, requestId, 'certificate'],
    queryFn: async () => {
      try {
        return await api<Blob>(`${BASE}/change-requests/${requestId}/certificate`, { blob: true })
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }
    },
    enabled: enabled && !!requestId,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

/** Approval lists stay current without F5: reload on open, when you come back to the tab, and every 20 seconds while it is in view. */
const LIVE = { refetchOnMount: 'always', refetchOnWindowFocus: true, refetchInterval: 20_000 } as const

/** Every change request from every company, newest first (the page splits them into tabs). */
export const usePlatformChangeRequests = () =>
  useQuery({
    queryKey: platformKeys.changeRequests,
    queryFn: () => api<ChangeRequest[]>(`${BASE}/change-requests`, { schema: z.array(changeRequestSchema) }),
    ...LIVE,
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


/**
 * Approves or rejects a change request (only when it waits for the platform admin). On approval the server applies
 * the change itself (new details, certificate, business type, or disables the account) and emails the company.
 */
export function useReviewChangeRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; status: 'APPROVED' | 'REJECTED'; reason?: string }) =>
      api<ChangeRequest>(`${BASE}/change-requests/${v.id}/review`, {
        method: 'PATCH',
        body: { status: v.status, ...(v.reason ? { reason: v.reason } : {}) },
        schema: changeRequestSchema,
      }),
    // the company itself may have changed (details, type, status), so its pages refresh too
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: platformKeys.changeRequests })
      void qc.invalidateQueries({ queryKey: platformKeys.companies })
    },
  })
}


// #endregion

// #region Subscriptions and plan prices

/** A company's subscription, as the platform admin sees it: the plan plus which company it belongs to. */
export const platformSubscriptionSchema = subscriptionSchema.extend({
  companyId: z.string().nullish(),
  companyBusinessName: z.string().nullish(),
})
/** One company's subscription. */
export type PlatformSubscription = z.infer<typeof platformSubscriptionSchema>

/** One plan's prices and limits (maxCompanyUsers / maxBranches null = unlimited). */
export const subscriptionCostSchema = z.object({
  id: z.string(),
  planName: z.string(),
  monthlyCost: z.number().nullish(),
  quarterlyCost: z.number().nullish(),
  annualCost: z.number().nullish(),
  maxCompanyUsers: z.number().nullish(),
  maxBranches: z.number().nullish(),
})
/** One plan's prices. */
export type SubscriptionCost = z.infer<typeof subscriptionCostSchema>

/** What the price form sends (planName only when adding a plan's prices). */
export type SubscriptionCostBody = {
  planName?: string
  monthlyCost: number
  quarterlyCost: number
  annualCost: number
  maxCompanyUsers: number | null
  maxBranches: number | null
}

/** Every company's subscription (the page splits them into tabs). */
export const usePlatformSubscriptions = () =>
  useQuery({
    queryKey: platformKeys.subscriptions,
    queryFn: () => api<PlatformSubscription[]>(`${BASE}/subscriptions`, { schema: z.array(platformSubscriptionSchema) }),
    ...LIVE,
  })

/** After a subscription change: the list here, and the companies' own plan views, refresh. */
function useRefreshSubscriptions() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: platformKeys.subscriptions })
    void qc.invalidateQueries({ queryKey: ['subscriptions'] })
  }
}

/** Approves or rejects a plan change. */
export function useSetSubscriptionStatus() {
  const refresh = useRefreshSubscriptions()
  return useMutation({
    mutationFn: (v: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      api<PlatformSubscription>(`${BASE}/subscriptions/${v.id}/status`, {
        method: 'PATCH',
        body: { status: v.status },
        schema: platformSubscriptionSchema,
      }),
    onSuccess: refresh,
  })
}

/** Marks a subscription paid or unpaid. */
export function useSetSubscriptionPayment() {
  const refresh = useRefreshSubscriptions()
  return useMutation({
    mutationFn: (v: { id: string; paymentStatus: 'PAID' | 'UNPAID' }) =>
      api<PlatformSubscription>(`${BASE}/subscriptions/${v.id}/payment`, {
        method: 'PATCH',
        body: { paymentStatus: v.paymentStatus },
        schema: platformSubscriptionSchema,
      }),
    onSuccess: refresh,
  })
}

/** Each plan's prices and user limit. */
export const useSubscriptionCosts = () =>
  useQuery({
    queryKey: platformKeys.costs,
    queryFn: () => api<SubscriptionCost[]>(`${BASE}/subscription-costs`, { schema: z.array(subscriptionCostSchema) }),
  })

/** Adds, edits or deletes a plan's prices; the plan list companies see refreshes too. */
export function useSubscriptionCostMutations() {
  const qc = useQueryClient()
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: platformKeys.costs })
    void qc.invalidateQueries({ queryKey: ['subscriptions'] })
  }
  const create = useMutation({
    mutationFn: (body: SubscriptionCostBody) =>
      api<SubscriptionCost>(`${BASE}/subscription-costs`, { method: 'POST', body, schema: subscriptionCostSchema }),
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: SubscriptionCostBody }) =>
      api(`${BASE}/subscription-costs/${id}`, { method: 'PUT', body }),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api(`${BASE}/subscription-costs/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  })
  return { create, update, remove }
}

// #endregion
