/**
 * ==========================================================================================
 *  AUTH API: sign in, two-factor code, sign out (real backend) and the demo-only extras
 * ==========================================================================================
 *
 * How signing in works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link loginRequest}: sends email + password; the reply has tokens, or says a code was emailed
 *   2. {@link verifyTwoFactorRequest}: sends email + the emailed code; the reply has the tokens
 *   3. {@link meRequest}: the signed-in user's own details (name, role, company, 2FA, platform admin), for anyone;
 *      {@link myBranchRequest} adds their branch (GET /users/me; /auth/me does not send it), and the branch a Head
 *      Branch user switched into (activeBranchId / activeBranchName, null when not switched);
 *      {@link companyUsersRequest} is the older fallback (the users list, needs USER_MANAGEMENT:READ)
 *   4. {@link logoutRequest}: ends the session on the server; {@link logoutAllRequest} ends every session of the user
 *   5. {@link forgotPasswordRequest}: emails a 6-digit reset code (5 minutes)
 *   6. {@link verifyResetCodeRequest}: checks the reset code first (it is not used up), then
 *      {@link resetPasswordRequest}: sets the new password with that code; {@link activateAccountRequest} is the
 *      same call, used by invited users (their invitation code is a reset code)
 *   7. {@link changePasswordRequest}: a signed-in user changes their password (needs the current one)
 *   8. Two-factor on/off: {@link requestEnableTwoFactorRequest} emails a code, {@link enableTwoFactorRequest} turns
 *      it on with that code, {@link disableTwoFactorRequest} turns it off with the current password
 *   9. Locked account (3 wrong passwords): {@link requestUnlockCodeRequest} emails an unlock code,
 *      {@link verifyUnlockCodeRequest} unlocks with it; then the user signs in again
 *  10. {@link switchBranchRequest}: a Head Branch user switches the session into a branch (no password), or back
 *      with null; the same token keeps working, the server remembers the branch
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { api } from './client'
import { z } from 'zod'
import {
  loginResponseSchema,
  messageResponseSchema,
  userResponseSchema,
  type LoginResponse,
  type UserResponse,
} from './schemas'

// #region Real backend (/api/v1/auth)

/** Signs in with email + password. */
export const loginRequest = (email: string, password: string) =>
  api<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    schema: loginResponseSchema,
    public: true,
  })

/** Finishes a two-factor sign-in with the emailed 6-digit code. */
export const verifyTwoFactorRequest = (email: string, otp: string) =>
  api<LoginResponse>('/api/v1/auth/verify-2fa', {
    method: 'POST',
    body: { email, otp },
    schema: loginResponseSchema,
    public: true,
  })

/** Ends this session on the server. */
export const logoutRequest = () => api('/api/v1/auth/logout', { method: 'POST' })

/** Ends every session of this user, on every device (this one included). */
export const logoutAllRequest = () => api('/api/v1/auth/logout-all', { method: 'POST' })

/** What GET /auth/me returns; every field may be missing, so an older server reply still parses. */
export const meResponseSchema = z.object({
  id: z.string().nullish(),
  firstName: z.string().nullish(),
  middleName: z.string().nullish(),
  lastName: z.string().nullish(),
  email: z.string().nullish(),
  phoneNumber: z.string().nullish(),
  roleName: z.string().nullish(),
  /** v5: ADMIN / MANAGER / ACCOUNTANT for built-in roles, null for custom ones (from GET /users/me) */
  roleCode: z.string().nullish(),
  /** COMPANY or INDIVIDUAL (from GET /users/me) */
  businessType: z.string().nullish(),
  companyId: z.string().nullish(),
  companyBusinessName: z.string().nullish(),
  twoFaEnabled: z.boolean().nullish(),
  platformAdmin: z.boolean().nullish(),
  /** the user's branch; null = head office (all branches). Filled from GET /users/me ({@link myBranchRequest}) */
  branchId: z.string().nullish(),
  branchName: z.string().nullish(),
  /** the branch a Head Branch user switched into; null when not switched. Filled from GET /users/me */
  activeBranchId: z.string().nullish(),
  activeBranchName: z.string().nullish(),
})
/** The signed-in user's own details. */
export type MeResponse = z.infer<typeof meResponseSchema>

/** The signed-in user's own details; any signed-in user may call it (no special permission). */
export const meRequest = () => api<MeResponse>('/api/v1/auth/me', { schema: meResponseSchema })

/** The user's branch fields: the effective branch (switched or own), and the switched branch (null when not switched). */
const branchFieldsSchema = z.object({
  roleCode: z.string().nullish(),
  businessType: z.string().nullish(),
  branchId: z.string().nullish(),
  branchName: z.string().nullish(),
  activeBranchId: z.string().nullish(),
  activeBranchName: z.string().nullish(),
})

/** The signed-in user's branch (GET /users/me, any signed-in user); branchId null = head office. */
export const myBranchRequest = () => api('/api/v1/users/me', { schema: branchFieldsSchema })

/** Switches the session into a branch (Head Branch users only), or back to Head Branch with null. */
export const switchBranchRequest = (branchId: string | null) =>
  api('/api/v1/auth/switch-branch', { method: 'POST', body: { branchId }, schema: branchFieldsSchema })

/** The signed-in user's company users (needs USER_MANAGEMENT:READ). */
export const companyUsersRequest = () =>
  api<UserResponse[]>('/api/v1/users', { schema: z.array(userResponseSchema) })

/** Forgot password: the backend emails a 6-digit reset code (valid 5 minutes). */
export const forgotPasswordRequest = (email: string) =>
  api('/api/v1/auth/forgot-password', {
    method: 'POST',
    body: { email },
    schema: messageResponseSchema.partial(),
    public: true,
  })

/** Checks a reset code without using it up (reset-password uses it). */
export const verifyResetCodeRequest = (email: string, otp: string) =>
  api('/api/v1/auth/verify-reset-otp', {
    method: 'POST',
    body: { email, otp },
    schema: messageResponseSchema.partial(),
    public: true,
  })

/** Emails an unlock code to a locked account (same reply whether or not the account is locked). */
export const requestUnlockCodeRequest = (email: string) =>
  api('/api/v1/auth/request-lockout-otp', {
    method: 'POST',
    body: { email },
    schema: messageResponseSchema.partial(),
    public: true,
  })

/** Unlocks the account with the emailed code; the user then signs in with their password. */
export const verifyUnlockCodeRequest = (email: string, otp: string) =>
  api('/api/v1/auth/verify-lockout-otp', {
    method: 'POST',
    body: { email, otp },
    schema: messageResponseSchema.partial(),
    public: true,
  })

/** Sets a new password with the emailed code (forgot password, and invitations). */
export const resetPasswordRequest = (email: string, otp: string, newPassword: string) =>
  api('/api/v1/auth/reset-password', {
    method: 'POST',
    body: { email, otp, newPassword },
    schema: messageResponseSchema.partial(),
    public: true,
  })

/** An invited user activates their account: the invitation code is a password-reset code. */
export const activateAccountRequest = resetPasswordRequest

/** A signed-in user changes their password; the backend checks the current one first. */
export const changePasswordRequest = (currentPassword: string, newPassword: string) =>
  api('/api/v1/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
    schema: messageResponseSchema.partial(),
  })

// #endregion

// #region Two-factor sign-in on/off

/** Step 1 of turning two-factor on: the backend emails a 6-digit code to the signed-in user. */
export const requestEnableTwoFactorRequest = () =>
  api('/api/v1/auth/request-enable-2fa', { method: 'POST', schema: messageResponseSchema.partial() })

/** Step 2: the emailed code turns two-factor on. */
export const enableTwoFactorRequest = (otp: string) =>
  api('/api/v1/auth/enable-2fa', { method: 'POST', body: { otp }, schema: messageResponseSchema.partial() })

/** Turns two-factor off; the backend checks the current password first. */
export const disableTwoFactorRequest = (currentPassword: string) =>
  api('/api/v1/auth/disable-2fa', { method: 'POST', body: { currentPassword }, schema: messageResponseSchema.partial() })

// #endregion
