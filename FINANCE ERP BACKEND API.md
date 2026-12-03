# Finance ERP — Authentication Module API

Base URLs:

- **Production**: `http://63.182.34.231` (AWS Lightsail, nginx reverse proxy → app on 8080)

All endpoints are under `/api/v1`.
Interactive docs: `GET /swagger-ui.html` (OpenAPI at `/v3/api-docs`).

## Conventions

- **Auth**: `Authorization: Bearer <accessToken>` on all endpoints except those marked **Public**.
- **Tokens**: opaque strings (server-side sessions), not JWT.
- **Errors**: `{ "timestamp": "...", "status": <int>, "error": "Bad Request", "message": "..." }` — `400` validation/business/malformed JSON, `401` unauthenticated/bad credentials/locked account, `403` missing permission, `404` not found, `429` rate-limited, `500` unexpected (details are only in server logs, never exposed to clients).
- **Company scope**: always derived from the authenticated principal; clients never send `companyId`.
- **Permissions**: authorities use `PAGE:ACTION` format (e.g. `USER_MANAGEMENT:CREATE`).

---

## 1. Company Registration — `/api/v1/companies`

### `POST /register` — Public

Submit a company registration; sends a 6-digit OTP to `companyEmail`.

```json
{
  "companyBusinessName": "Test Finance Co",
  "companyEmail": "company@example.com",
  "tinNumber": "123456789",
  "companyPhoneNumber": "+255700000000",
  "applicantNidaNumber": "19900101123450000125",
  "applicantName": "Jane Doe",
  "country": "Tanzania",
  "region": "Dar es Salaam",
  "district": "Ilala",
  "companyCurrency": "TZS",
  "adminFirstName": "Jane",
  "adminMiddleName": "M",
  "adminLastName": "Doe",
  "adminEmail": "jane@example.com",
  "adminPhoneNumber": "+255700000001",
  "adminPosition": "Director",
  "adminPassword": "Str0ng!Passw0rd"
}
```

- **Required**: `companyBusinessName`, `companyEmail` (valid email), `tinNumber`, `adminFirstName`, `adminLastName`, `adminEmail`, `adminPassword` (≥ 12 chars).
- **202** `{ "message": "Registration received. A verification code was sent to the company email." }`

### `POST /verify-email-otp` — Public

Verify the email OTP. Atomically creates the company, protected `Admin` role, admin user, credentials, and grants Admin all permissions.

```json
{ "email": "company@example.com", "otp": "123456" }
```

- **200** `CompanyProfileResponse` (see below) with `registrationStatus: "ACTIVE"`.
- **400** `No pending registration for this email` if the registration was never submitted — or if the server restarted after `register` (see caveat below).

> **Caveat — pending registrations are in-memory**: between `register` and
> `verify-email-otp`, the registration payload is held in memory, not in the
> database. If the application restarts in that window, the pending registration
> is lost and the user must call `register` again. Verify promptly (the OTP
> itself expires after 5 minutes anyway).

### `POST /resend-email-otp` — Public

```json
{ "email": "company@example.com" }
```

- **200** `{ "message": "If a registration is pending..." }` — 60 s resend cooldown; response is identical whether or not a registration exists.

### `GET /profile` — `COMPANY_PROFILE:READ`

**200** `CompanyProfileResponse`.

### `PUT /profile` — `COMPANY_PROFILE:UPDATE`

All fields optional; only provided fields are updated.

```json
{ "companyBusinessName": "...", "companyPhoneNumber": "...",
  "country": "...", "region": "...", "district": "...", "companyCurrency": "TZS" }
```

- **200** `CompanyProfileResponse`.

### `POST /profile/logo` — `COMPANY_PROFILE:UPDATE`

`multipart/form-data`, part name `file`. Allowed types: PNG, JPEG, WebP.

- **200** `{ "logoPath": "uploads/logos/<uuid>.png" }`

### `CompanyProfileResponse`

```json
{
  "id": "uuid", "companyId": "TES123456789",
  "companyBusinessName": "Test Finance Co",
  "companyEmail": "company@example.com",
  "tinNumber": "123456789", "companyPhoneNumber": "+255...",
  "country": "...", "region": "...", "district": "...",
  "companyCurrency": "TZS", "companyLogoPath": "...",
  "registrationStatus": "ACTIVE", "emailVerifiedAt": "2026-12-01T11:50:00Z"
}
```

`applicantNidaNumber` is intentionally excluded (sensitive).

---

## 2. Authentication — `/api/v1/auth`

### `POST /login` — Public

```json
{ "email": "jane@example.com", "password": "Str0ng!Passw0rd" }
```

- **200** — authenticated:
  ```json
  { "twoFaRequired": false, "accessToken": "...",
    "refreshToken": "...", "expiresAt": "2026-12-01T12:00:00Z",
    "permissions": ["DASHBOARD:READ", ...] }
  ```
- **200** — 2FA challenge: `{ "twoFaRequired": true, "accessToken": null, ... }` → OTP emailed, continue with `verify-2fa`.
- **401** `Invalid credentials` — same response for unknown email and wrong password (non-enumerating).
- **401** `Account is temporarily locked. Please try again later.` — during the 30-min lock window, even with the correct password.
- **401** `Account verification required.` — lock expired but OTP verification still pending.
- **429** rate limit (20/min per IP, 10/10min per email).
- 3 failures within 10 min → account locked 30 min + OTP verification required.
  The lockout OTP can be requested **immediately** — no need to wait out the lock; see the lockout flow in section 7.

### `POST /verify-2fa` — Public

```json
{ "email": "jane@example.com", "otp": "123456" }
```

- **200** — same authenticated `LoginResponse` as `login`.

### `POST /request-lockout-otp` — Public

```json
{ "email": "jane@example.com" }
```

- **200** — sends a `LOCKOUT` OTP if the account is locked (non-enumerating: same response when the account does not exist or is not locked).

### `POST /verify-lockout-otp` — Public

```json
{ "email": "jane@example.com", "otp": "123456" }
```

- **200** `{ "message": "Account verified. You may now sign in with your password." }` — clears lockout; password login still required.

### `POST /refresh` — Public

```json
{ "refreshToken": "..." }
```

- **200** `{ "accessToken": "...", "refreshToken": "...", "expiresAt": "..." }` — refresh token rotates; the old one is invalidated.

### `POST /logout` — Bearer

Revokes the session whose access token is presented. **200** `{ "message": "Signed out" }`

### `POST /logout-all` — Bearer

Revokes every session of the authenticated user. **200** `{ "message": "All sessions revoked" }`

### `POST /forgot-password` — Public

```json
{ "email": "jane@example.com" }
```

- **200** — sends a `PASSWORD_RESET` OTP if the account exists (5/30min per email rate limit; non-enumerating response).

### `POST /verify-reset-otp` — Public

```json
{ "email": "jane@example.com", "otp": "123456" }
```

- **200** `{ "message": "Code verified" }` — check only; the code is **consumed by `reset-password`**, not here.

### `POST /reset-password` — Public

```json
{ "email": "jane@example.com", "otp": "123456", "newPassword": "N3w!Password12" }
```

- **200** `{ "message": "Password updated" }` — consumes the OTP, revokes all sessions, marks invited users verified.
- Also the activation path for invited users (invitation codes are `PASSWORD_RESET` OTPs).

### `POST /change-password` — Bearer

```json
{ "currentPassword": "...", "newPassword": "N3w!Password12" }
```

- **200** `{ "message": "Password changed. Please sign in again." }` — revokes all sessions.

### `POST /request-enable-2fa` — Bearer

Sends an `ENABLE_2FA` OTP to the user's email. **200** `{ "message": "Confirmation code sent to your email" }`

### `POST /enable-2fa` — Bearer

```json
{ "otp": "123456" }
```

- **200** `{ "message": "Two-factor authentication enabled" }`

### `POST /disable-2fa` — Bearer

```json
{ "currentPassword": "..." }
```

- **200** `{ "message": "Two-factor authentication disabled" }` — requires re-authentication.

---

## 3. User Management — `/api/v1/users` (all Bearer)

| Method | Path | Permission | Body / Result |
|---|---|---|---|
| `POST` | `/` | `USER_MANAGEMENT:CREATE` | `CreateUserRequest` → **201** `UserResponse` |
| `GET` | `/` | `USER_MANAGEMENT:READ` | → `UserResponse[]` (company-scoped) |
| `GET` | `/{id}` | `USER_MANAGEMENT:READ` | → `UserResponse` |
| `PUT` | `/{id}` | `USER_MANAGEMENT:UPDATE` | `UpdateUserRequest` → `UserResponse` |
| `PATCH` | `/{id}/status` | `USER_MANAGEMENT:UPDATE` | `{ "active": false }` → `UserResponse`; deactivation revokes sessions; last active Admin cannot be deactivated |
| `PATCH` | `/{id}/role` | `USER_MANAGEMENT:UPDATE` | `{ "roleId": "uuid" }` → `UserResponse`; role must belong to same company; last active Admin keeps its role |
| `POST` | `/{id}/resend-invitation` | `USER_MANAGEMENT:UPDATE` | → `{ "message": "Invitation sent" }` |

`CreateUserRequest`:
```json
{ "firstName": "John", "middleName": null, "lastName": "Smith",
  "email": "john@example.com", "phoneNumber": "+255...",
  "companyPosition": "Accountant", "roleId": "uuid" }
```

`UpdateUserRequest`: `firstName`, `middleName`, `lastName`, `phoneNumber`, `companyPosition`, `country`, `region`, `district` — all optional.

`UserResponse`:
```json
{ "id": "uuid", "firstName": "John", "middleName": null,
  "lastName": "Smith", "email": "john@example.com",
  "phoneNumber": "...", "companyPosition": "...",
  "active": true, "verified": false,
  "roleId": "uuid", "roleName": "Accountant",
  "createdAt": "...", "updatedAt": "..." }
```

---

## 4. Role Management — `/api/v1/roles` (all Bearer)

| Method | Path | Permission | Result |
|---|---|---|---|
| `POST` | `/` | `ROLE_MANAGEMENT:CREATE` | `{ "roleName": "...", "description": "..." }` → **201** `RoleResponse` |
| `GET` | `/` | `ROLE_MANAGEMENT:READ` | `RoleResponse[]` (company-scoped) |
| `GET` | `/{id}` | `ROLE_MANAGEMENT:READ` | `RoleResponse` |
| `PUT` | `/{id}` | `ROLE_MANAGEMENT:UPDATE` | `UpdateRoleRequest` → `RoleResponse`; system roles cannot be renamed |
| `DELETE` | `/{id}` | `ROLE_MANAGEMENT:DELETE` | **204**; system roles and roles in use cannot be deleted |
| `GET` | `/{id}/permissions` | `ROLE_MANAGEMENT:READ` | `PermissionResponse[]` |
| `PUT` | `/{id}/permissions` | `ROLE_MANAGEMENT:UPDATE` | `{ "permissionIds": ["uuid", ...] }` → `PermissionResponse[]` (replaces the set) |

`RoleResponse`: `{ "id", "roleName", "description", "systemRole", "createdAt", "updatedAt" }`

---

## 5. Permissions — `/api/v1/permissions` (all Bearer)

| Method | Path | Result |
|---|---|---|
| `GET` | `/` | `PermissionResponse[]` — full catalogue |
| `GET` | `/grouped` | `{ "PAGE": [PermissionResponse...] }` grouped map |
| `GET` | `/my-permissions` | `["DASHBOARD:READ", ...]` — effective authorities of the caller |

`PermissionResponse`:
```json
{ "id": "uuid", "page": "USER_MANAGEMENT", "action": "CREATE",
  "authority": "USER_MANAGEMENT:CREATE", "description": "..." }
```

Seeded pages: `DASHBOARD`, `COMPANY_PROFILE`, `USER_MANAGEMENT`, `ROLE_MANAGEMENT`, `GENERAL_LEDGER`, `ACCOUNTS_PAYABLE`, `ACCOUNTS_RECEIVABLE`, `REPORTS`.

---

## 6. Platform Admin — `/api/v1/platform` (all Bearer + `PLATFORM:ADMIN`)

Cross-company management. The `PLATFORM:ADMIN` authority is granted to
users flagged `is_platform_admin` — it bypasses company scoping.

| Method | Path | Result |
|---|---|---|
| `GET` | `/companies` | `CompanyProfileResponse[]` — all companies |
| `GET` | `/companies/{id}` | `CompanyProfileResponse` |
| `PATCH` | `/companies/{id}/status` | `{ "status": "ACTIVE\|SUSPENDED\|PENDING_VERIFICATION" }` → `CompanyProfileResponse`; suspending revokes all company sessions |
| `GET` | `/companies/{id}/users` | `UserResponse[]` |
| `GET` | `/users` | `UserResponse[]` — all users, all companies |
| `PATCH` | `/users/{id}/status` | `{ "active": false }` → `UserResponse`; deactivation revokes sessions; cannot self-deactivate |
| `PATCH` | `/users/{id}/platform-admin` | `{ "platformAdmin": true }` → `UserResponse`; grant/revoke; cannot change own flag |

**Bootstrap**: `PlatformAdminSeeder` creates the first platform admin at
startup in an internal "Platform Operations" company, driven by:

| Config key | Env var | Dev default |
|---|---|---|
| `app.platform.admin-email` | `PLATFORM_ADMIN_EMAIL` | `superadmin@finerp.com` |
| `app.platform.admin-password` | `PLATFORM_ADMIN_PASSWORD` | *(none — must be set; seeding skipped otherwise)* |
| `app.platform.admin-name` | `PLATFORM_ADMIN_NAME` | `Platform Admin` |

Idempotent — re-running only re-grants the flag if it was removed.
**Rotate the default password before any non-local deployment.**

---

## 7. Flows

```text
Register company     POST /companies/register            → OTP → companyEmail
Verify email         POST /companies/verify-email-otp    → company + Admin + first user created
Login                POST /auth/login                    → tokens (or twoFaRequired)
  └ 2FA              POST /auth/verify-2fa               → tokens
Locked account       POST /auth/request-lockout-otp
                     POST /auth/verify-lockout-otp       → retry /auth/login
Reset password       POST /auth/forgot-password          → OTP
                     POST /auth/verify-reset-otp         (optional check)
                     POST /auth/reset-password           → consumes OTP, revokes sessions
Refresh session      POST /auth/refresh                  → new token pair (rotation)
```

## 8. Security notes

- Passwords: Argon2id, minimum 12 chars. OTPs: 6 digits, HMAC-SHA-256 digest stored, 5-min expiry, max 5 attempts, 60-s resend cooldown.
- Sessions: 30-min idle timeout, 12-hour absolute limit; access TTL 30 min, refresh TTL 7 days.
- Login lockout: 3 failures / 10 min → 30-min lock + OTP-gated unlock. The OTP can be requested and verified while the lock is still active (early unlock).
- Public OTP endpoints are IP rate-limited: `register` 10/hour, `resend-email-otp` 5/10min, `request-lockout-otp` 5/10min, `forgot-password` 5/10min.
- `X-Forwarded-For` is ignored unless `app.security.trust-proxy-headers=true` — enable it only behind a trusted reverse proxy.
- Rate limits are per-JVM (Bucket4j, in-memory); use a shared store for multi-instance deployments. Restarting the app resets all buckets.
- OTP emails are sent for real in production (Gmail SMTP); use test mailboxes you control when testing registration/lockout/reset flows.
