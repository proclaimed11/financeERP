/**
 * ==========================================================================================
 *  COMPANIES API: registers a new company, verifies its email, and reads / edits the company profile (real backend)
 * ==========================================================================================
 *
 * How registration works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link RegisterCompanyBody}: the details typed in the register form (Company or Individual)
 *   2. {@link registerCompanyRequest}: sends them (+ the certificate file for a Company);
 *      the server emails a 6-digit code
 *   3. {@link resendCompanyOtpRequest}: asks for a new code (once every 60 seconds)
 *   4. {@link verifyCompanyOtpRequest}: sends the code; the server creates the company and its admin
 *   5. {@link companyProfileSchema}: checks the company the server sends back
 *   6. {@link useMyCompany}: after sign-in, the signed-in user's own company (name shown on the dashboard)
 *   7. {@link useCompanyProfileMutations}: the Company Profile page saves the details ({@link UpdateCompanyBody})
 *      and uploads the logo or the registration certificate
 *   8. {@link useCompanyFile}: downloads the logo or certificate to show it (the stored path is not a link)
 *   9. Saving the details does not change them at once: it sends a change request that waits for the platform
 *      admin ({@link ChangeRequest}); {@link useMyChangeRequests} lists the company's own requests, and
 *      {@link useWaitingForMe} the ids whose current step this user may decide (?waitingForMe=true, v5)
 *  10. {@link useCompanyProfileMutations}.changeType asks to switch Company <-> Individual (a new certificate is
 *      sent along when becoming a Company); it also waits for the platform admin
 *  11. {@link useCompanyProfileMutations}.requestEmail / .verifyEmail: changes the company email in two steps, a
 *      6-digit code is emailed to the NEW address and typed back; it applies at once (no platform approval)
 *  12. {@link useCompanyProfileMutations}.requestDeactivate asks to switch the account off (never deleted; the platform
 *      admin can switch it back on); for a Company it is approved inside the company first (Manager, then Admin:
 *      .review), then by the platform admin
 *  13. {@link useCompanyProfileMutations}.setApprovalChain asks to change that internal chain (up to 2 Head Branch role
 *      names, in order: step 1 = MANAGER stage, step 2 = ADMIN stage); it applies after the platform admin approves.
 *      The chain in force is on the profile ({@link CompanyProfile} approvalHierarchy)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiError, api } from './client'
// platform.ts also imports from this file; both only use each other's values inside functions, so this is safe
import { changeRequestSchema, type ChangeRequest } from './platform'
import { messageResponseSchema, type MessageResponse } from './schemas'

// #region Shapes

/** COMPANY needs a certificate and a platform admin's approval; INDIVIDUAL is approved at once. */
export type BusinessType = 'COMPANY' | 'INDIVIDUAL'

/** What POST /companies/register expects in its "data" part. Optional fields can be left out. */
export type RegisterCompanyBody = {
  companyBusinessName: string
  companyEmail: string
  businessType: BusinessType
  tinNumber: string
  companyPhoneNumber?: string
  applicantNidaNumber?: string
  applicantName?: string
  country?: string
  region?: string
  district?: string
  companyCurrency?: string
  adminFirstName: string
  adminMiddleName?: string
  adminLastName: string
  adminEmail: string
  adminPhoneNumber?: string
  adminPosition?: string
  adminPassword: string
}

/** The company the server returns once the email is verified. */
export const companyProfileSchema = z.object({
  id: z.string(),
  companyId: z.string(),
  companyBusinessName: z.string(),
  companyEmail: z.string(),
  tinNumber: z.string().nullish(),
  companyPhoneNumber: z.string().nullish(),
  country: z.string().nullish(),
  region: z.string().nullish(),
  district: z.string().nullish(),
  companyCurrency: z.string().nullish(),
  companyLogoPath: z.string().nullish(),
  registrationStatus: z.string(),
  businessType: z.string().nullish(),
  companyStatus: z.string().nullish(),
  /** PENDING_REVIEW | APPROVED | REJECTED: only APPROVED companies can sign in */
  approvalStatus: z.string().nullish(),
  approvalRejectionReason: z.string().nullish(),
  registrationCertificatePath: z.string().nullish(),
  /** the internal approval chain in force, in order (role names); [] = straight to the platform admin */
  approvalHierarchy: z.array(z.string()).nullish(),
  emailVerifiedAt: z.string().nullish(),
  createdAt: z.string().nullish(),
})
export type CompanyProfile = z.infer<typeof companyProfileSchema>

// #endregion

// #region Requests (all public: no login needed)

/** Sends the registration as a file form: "data" (the details as JSON) + "certificate" (Company only). */
export const registerCompanyRequest = (body: RegisterCompanyBody, certificate?: File | null) => {
  const form = new FormData()
  form.append('data', new Blob([JSON.stringify(body)], { type: 'application/json' }))
  if (certificate) form.append('certificate', certificate)
  return api<MessageResponse>('/api/v1/companies/register', {
    method: 'POST',
    body: form,
    schema: messageResponseSchema,
    public: true,
  })
}

/** Asks for a new code for a pending registration. */
export const resendCompanyOtpRequest = (email: string) =>
  api<MessageResponse>('/api/v1/companies/resend-email-otp', {
    method: 'POST',
    body: { email },
    schema: messageResponseSchema,
    public: true,
  })

/** Sends the code; on success the company, Admin role and admin user are created. */
export const verifyCompanyOtpRequest = (email: string, otp: string) =>
  api<CompanyProfile>('/api/v1/companies/verify-email-otp', {
    method: 'POST',
    body: { email, otp },
    schema: companyProfileSchema,
    public: true,
  })

// #endregion

// #region Signed in

/** The cache key of the signed-in user's company. */
const MY_COMPANY = ['companies', 'profile']

/** The signed-in user's own company (needs COMPANY_PROFILE:READ; nothing is shown when not allowed). */
export const useMyCompany = (enabled = true) =>
  useQuery({
    queryKey: MY_COMPANY,
    queryFn: () => api<CompanyProfile>('/api/v1/companies/profile', { schema: companyProfileSchema }),
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

/** The details a company admin may change (needs COMPANY_PROFILE:UPDATE); email, TIN and type are fixed. */
export type UpdateCompanyBody = {
  companyBusinessName: string
  companyPhoneNumber: string
  country: string
  region: string
  district: string
  companyCurrency: string
}

/** The company's own change requests, newest first (needs COMPANY_PROFILE:READ); a pending one blocks a new save. */
export const useMyChangeRequests = (enabled = true) =>
  useQuery({
    queryKey: [...MY_COMPANY, 'change-requests'],
    queryFn: () =>
      api<ChangeRequest[]>('/api/v1/companies/profile/change-requests', { schema: z.array(changeRequestSchema) }),
    enabled,
    retry: false,
  })

/** The ids of the requests whose current step this user may decide (the server decides, branch steps included). */
export const useWaitingForMe = (enabled = true) =>
  useQuery({
    queryKey: [...MY_COMPANY, 'change-requests', 'waiting-for-me'],
    queryFn: async () => {
      const list = await api<ChangeRequest[]>('/api/v1/companies/profile/change-requests', {
        params: { waitingForMe: true },
        schema: z.array(changeRequestSchema),
      })
      return new Set(list.map((r) => r.id))
    },
    enabled,
    retry: false,
  })

/** Which file is uploaded: the logo, or the registration certificate. */
export type CompanyFileKind = 'logo' | 'certificate'

/**
 * The company's logo or certificate as a file (needs COMPANY_PROFILE:READ), or null when none is stored (404).
 * It sits under the company's cache key, so an upload refreshes it too.
 */
export const useCompanyFile = (kind: CompanyFileKind, enabled = true) =>
  useQuery({
    queryKey: [...MY_COMPANY, 'file', kind],
    queryFn: async () => {
      try {
        return await api<Blob>(`/api/v1/companies/profile/${kind}`, { blob: true })
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }
    },
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

/** Saves the profile and uploads its files; every success refreshes the company everywhere (e.g. the header). */
export function useCompanyProfileMutations() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: MY_COMPANY })

  // the details are not changed yet: the reply is the change request waiting for the platform admin
  const update = useMutation({
    mutationFn: (body: UpdateCompanyBody) =>
      api<ChangeRequest>('/api/v1/companies/profile', { method: 'PUT', body, schema: changeRequestSchema }),
    onSuccess: () => void refresh(),
  })

  const upload = useMutation({
    mutationFn: ({ kind, file }: { kind: CompanyFileKind; file: File }) => {
      const form = new FormData()
      form.append('file', file)
      return api(`/api/v1/companies/profile/${kind}`, { method: 'POST', body: form, schema: messageResponseSchema.partial() })
    },
    onSuccess: () => void refresh(),
  })

  // Company <-> Individual; the certificate is only sent (and required) when becoming a Company
  const changeType = useMutation({
    mutationFn: ({ businessType, certificate }: { businessType: BusinessType; certificate?: File }) => {
      const form = new FormData()
      form.append('businessType', businessType)
      if (businessType === 'COMPANY' && certificate) form.append('certificate', certificate)
      return api('/api/v1/companies/profile/business-type', { method: 'POST', body: form, schema: messageResponseSchema.partial() })
    },
    onSuccess: () => void refresh(),
  })

  // email step 1: the server emails a 6-digit code to the new address (also used for "Resend code")
  const requestEmail = useMutation({
    mutationFn: (newEmail: string) =>
      api<MessageResponse>('/api/v1/companies/profile/email-change/request', {
        method: 'POST',
        body: { newEmail },
        schema: messageResponseSchema,
      }),
  })

  // email step 2: the code is checked and the email changes straight away
  const verifyEmail = useMutation({
    mutationFn: (body: { newEmail: string; otp: string }) =>
      api<CompanyProfile>('/api/v1/companies/profile/email-change/verify', {
        method: 'POST',
        body,
        schema: companyProfileSchema,
      }),
    onSuccess: () => void refresh(),
  })

  // asks to switch the account off; nothing changes until every step approves
  const requestDeactivate = useMutation({
    mutationFn: () =>
      api('/api/v1/companies/profile/deactivate-request', { method: 'POST', schema: messageResponseSchema.partial() }),
    onSuccess: () => void refresh(),
  })

  // the company's own Manager / Admin approves (moves it to the next step) or rejects (closes it)
  const review = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'APPROVE' | 'REJECT'; reason?: string }) =>
      api<ChangeRequest>(`/api/v1/companies/profile/change-requests/${id}/review`, {
        method: 'POST',
        body: { action, reason },
        schema: changeRequestSchema,
      }),
    onSuccess: () => void refresh(),
  })

  // asks to change the internal approval chain (PUT /profile/approval-hierarchy); applies after platform approval
  const setApprovalChain = useMutation({
    mutationFn: (roles: string[]) =>
      api<ChangeRequest>('/api/v1/companies/profile/approval-hierarchy', {
        method: 'PUT',
        body: { roles },
        schema: changeRequestSchema,
      }),
    onSuccess: () => void refresh(),
  })

  return { update, upload, changeType, requestEmail, verifyEmail, requestDeactivate, review, setApprovalChain }
}

// #endregion
