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
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'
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

/** Which file is uploaded: the logo, or the registration certificate. */
export type CompanyFileKind = 'logo' | 'certificate'

/** Saves the profile and uploads its files; every success refreshes the company everywhere (e.g. the header). */
export function useCompanyProfileMutations() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: MY_COMPANY })

  const update = useMutation({
    mutationFn: (body: UpdateCompanyBody) =>
      api<CompanyProfile>('/api/v1/companies/profile', { method: 'PUT', body, schema: companyProfileSchema }),
    onSuccess: (company) => {
      qc.setQueryData(MY_COMPANY, company)
      void refresh()
    },
  })

  const upload = useMutation({
    mutationFn: ({ kind, file }: { kind: CompanyFileKind; file: File }) => {
      const form = new FormData()
      form.append('file', file)
      return api(`/api/v1/companies/profile/${kind}`, { method: 'POST', body: form, schema: messageResponseSchema.partial() })
    },
    onSuccess: () => void refresh(),
  })

  return { update, upload }
}

// #endregion
