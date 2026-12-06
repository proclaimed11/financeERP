/**
 * ==========================================================================================
 *  AUTH API: sign in, two-factor code, sign out (real backend) and the demo-only extras
 * ==========================================================================================
 *
 * How signing in works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link loginRequest}: sends email + password; the reply has tokens, or says a code was emailed
 *   2. {@link verifyTwoFactorRequest}: sends email + the emailed code; the reply has the tokens
 *   3. {@link companyUsersRequest}: reads the company's users, to find the signed-in user's name and role
 *   4. {@link logoutRequest}: ends the session on the server
 *   4b. {@link activateAccountRequest}: an invited user sets their password with the emailed code
 *   5. Demo backend (until their steps): {@link forgotPasswordRequest}, {@link resetPasswordRequest},
 *      {@link toggleTwoFactorRequest}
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
  type MessageResponse,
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

/** The signed-in user's company users (needs USER_MANAGEMENT:READ). */
export const companyUsersRequest = () =>
  api<UserResponse[]>('/api/v1/users', { schema: z.array(userResponseSchema) })

/** An invited user activates their account: the invitation code is a password-reset code. */
export const activateAccountRequest = (email: string, otp: string, newPassword: string) =>
  api('/api/v1/auth/reset-password', {
    method: 'POST',
    body: { email, otp, newPassword },
    schema: messageResponseSchema.partial(),
    public: true,
  })

// #endregion

// #region Demo backend (replaced in later steps)

/** Forgot password: sends a reset code (demo). */
export const forgotPasswordRequest = (email: string) =>
  api<MessageResponse>('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
    schema: messageResponseSchema,
    public: true,
  })

/** Sets a new password with the reset code (demo). */
export const resetPasswordRequest = (email: string, code: string, newPassword: string) =>
  api<MessageResponse>('/api/auth/reset-password', {
    method: 'POST',
    body: { email, code, newPassword },
    schema: messageResponseSchema,
    public: true,
  })

/** Turns two-factor on or off (demo). */
export const toggleTwoFactorRequest = (enabled: boolean) =>
  api<MessageResponse>('/api/auth/2fa/toggle', {
    method: 'POST',
    body: { enabled },
    schema: messageResponseSchema,
  })

// #endregion
