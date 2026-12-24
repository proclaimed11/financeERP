/**
 * ==========================================================================================
 *  SCHEMAS: the shape of form inputs and server replies, checked with zod
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link loginSchema}: checks the sign-in form before it is sent
 *   2. {@link loginResponseSchema}: checks the real login reply (tokens + permissions)
 *   3. {@link userResponseSchema} / {@link roleResponseSchema}: check a real user record and a real role
 *   4. {@link messageResponseSchema}: checks simple { message } replies
 *   5. {@link permissionSchema}: demo-backend shape, still used by sample pages
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { z } from 'zod'

// the API asks for at least 8 characters (minPasswordLength in /api/security/settings)
export const MIN_PASSWORD = 8

/* ---------- requests (also used to validate the forms) ---------- */

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})


export type LoginInput = z.infer<typeof loginSchema>

export const twoFactorSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})
export type TwoFactorInput = z.infer<typeof twoFactorSchema>

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
})
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().min(1, 'Enter your email address').email('Enter a valid email address'),
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    newPassword: z.string().min(MIN_PASSWORD, `New password must be at least ${MIN_PASSWORD} characters`),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ['confirm'],
    message: 'The two passwords do not match',
  })
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

/* ---------- responses ---------- */

export const permissionSchema = z.object({
  id: z.number(),
  area: z.string(),
  page: z.string().nullable().optional(),
  action: z.string(),
  label: z.string().optional(),
  kind: z.string().nullable().optional(),
})
export type Permission = z.infer<typeof permissionSchema>

/** Reply of POST /api/v1/auth/login and /verify-2fa. twoFaRequired = no tokens yet, a code was emailed. */
export const loginResponseSchema = z.object({
  twoFaRequired: z.boolean().nullish(),
  accessToken: z.string().nullish(),
  refreshToken: z.string().nullish(),
  expiresAt: z.string().nullish(),
  /** "PAGE:ACTION" strings, e.g. "USER_MANAGEMENT:READ"; a platform admin has "PLATFORM:ADMIN" */
  permissions: z.array(z.string()).nullish(),
})
export type LoginResponse = z.infer<typeof loginResponseSchema>

/** One user from the real backend (UserResponse). */
export const userResponseSchema = z.object({
  id: z.string(),
  firstName: z.string().nullish(),
  middleName: z.string().nullish(),
  lastName: z.string().nullish(),
  email: z.string(),
  phoneNumber: z.string().nullish(),
  country: z.string().nullish(),
  region: z.string().nullish(),
  district: z.string().nullish(),
  companyPosition: z.string().nullish(),
  roleId: z.string().nullish(),
  roleName: z.string().nullish(),
  /** the fixed role key (ADMIN / MANAGER / ACCOUNTANT); null for a custom role */
  roleCode: z.string().nullish(),
  /** the branch of the user's role; null = head office (all branches) */
  branchId: z.string().nullish(),
  branchName: z.string().nullish(),
  active: z.boolean().nullish(),
  verified: z.boolean().nullish(),
  createdAt: z.string().nullish(),
})
export type UserResponse = z.infer<typeof userResponseSchema>

/** One role from the real backend (RoleResponse). systemRole = built in (e.g. Admin), cannot be deleted; branchId null = head office. */
export const roleResponseSchema = z.object({
  id: z.string(),
  roleName: z.string(),
  /** the fixed role key (ADMIN / MANAGER / ACCOUNTANT); null for a custom role */
  roleCode: z.string().nullish(),
  description: z.string().nullish(),
  systemRole: z.boolean().nullish(),
  branchId: z.string().nullish(),
  createdAt: z.string().nullish(),
})
export type RoleResponse = z.infer<typeof roleResponseSchema>

// forgot password, reset password, logout and 2fa toggle all answer with { success, message }
export const messageResponseSchema = z.object({
  success: z.boolean().optional(),
  message: z.string(),
})
export type MessageResponse = z.infer<typeof messageResponseSchema>
