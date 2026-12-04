# Finance ERP — Authentication Module API

Base URLs:

- **Production**: `http://63.182.34.231` (AWS Lightsail, nginx reverse proxy → app on 8080)
- **Development**: `http://localhost:8080`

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

`multipart/form-data` — part `data` is the JSON payload below, part
`certificate` is an optional business registration certificate file
(PNG/JPEG/PDF, max 5 MB, magic bytes verified). Sends a 6-digit OTP to
`companyEmail`.

```json
{
  "companyBusinessName": "Test Finance Co",
  "companyEmail": "company@example.com",
  "businessType": "COMPANY",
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

- **Required**: `companyBusinessName`, `companyEmail` (valid email), `tinNumber`, `businessType`, `adminFirstName`, `adminLastName`, `adminEmail`, `adminPassword` (≥ 12 chars).
- **`businessType`**: `COMPANY` or `INDIVIDUAL`.
- **Certificate rules**: required when `businessType=COMPANY`; rejected when `businessType=INDIVIDUAL`.
- **202** `{ "message": "Registration received. A verification code was sent to the company email." }`
- **400** `Business registration certificate is required for company accounts` / `Individual accounts cannot upload a registration certificate`.

### `POST /verify-email-otp` — Public

Verify the email OTP. Atomically creates the company, a `DEFAULT`
subscription (`APPROVED`/`PAID`), the protected `Admin` role, admin user,
credentials, and grants Admin all permissions.

```json
{ "email": "company@example.com", "otp": "123456" }
```

- **200** `CompanyProfileResponse` (see below) with `registrationStatus: "ACTIVE"`.
- **Approval state after verify**: `COMPANY` accounts start `approvalStatus: "PENDING_REVIEW"` until a platform admin approves them; `INDIVIDUAL` accounts are auto-`APPROVED`. A pending/rejected company cannot log in.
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

### `POST /profile/certificate` — `COMPANY_PROFILE:UPDATE`

Replace the business registration certificate. `COMPANY` accounts only;
`multipart/form-data`, part name `file`.

- **200** `{ "message": "Registration certificate updated" }`
- **400** `Individual accounts do not hold a registration certificate`.

### `CompanyProfileResponse`

```json
{
  "id": "uuid", "companyId": "TES123456789",
  "companyBusinessName": "Test Finance Co",
  "companyEmail": "company@example.com",
  "tinNumber": "123456789", "companyPhoneNumber": "+255...",
  "country": "...", "region": "...", "district": "...",
  "companyCurrency": "TZS", "companyLogoPath": "...",
  "registrationStatus": "ACTIVE",
  "businessType": "COMPANY",
  "companyStatus": "ACTIVE",
  "approvalStatus": "PENDING_REVIEW",
  "approvalRejectionReason": null,
  "registrationCertificatePath": "stored",
  "emailVerifiedAt": "2026-12-01T11:50:00Z",
  "createdAt": "2026-12-01T11:45:00Z"
}
```

- `registrationStatus`: `PENDING_VERIFICATION` | `ACTIVE` (email-OTP lifecycle).
- `companyStatus`: `ACTIVE` | `DISABLED` (platform-admin operational switch).
- `approvalStatus`: `PENDING_REVIEW` | `APPROVED` | `REJECTED` (platform-admin review of `COMPANY` accounts).
- `registrationCertificatePath`: `"stored"` when a certificate exists, `null` otherwise — the real path is never exposed.
- `applicantNidaNumber` is intentionally excluded (sensitive).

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

**Seat limits (subscriptions)**: `POST /users` enforces the company's plan
user limit — `403` when the active-user count already equals
`companyUsersAccount` for `COMPANY` accounts. `INDIVIDUAL` accounts can never
add users (`403` — the registered admin is the only allowed user). Creation
also requires the subscription to be `APPROVED`.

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

Seeded pages: `DASHBOARD`, `COMPANY_PROFILE`, `USER_MANAGEMENT`, `ROLE_MANAGEMENT`, `GENERAL_LEDGER`, `ACCOUNTS_PAYABLE`, `ACCOUNTS_RECEIVABLE`, `REPORTS`, `SUBSCRIPTION`.

---

## 5b. Subscriptions — `/api/v1/subscriptions` (all Bearer)

Tenant-facing plan management. Permissions: `SUBSCRIPTION:READ` for reads,
`SUBSCRIPTION:UPDATE` for change requests.

| Method | Path | Permission | Result |
|---|---|---|---|
| `GET` | `/current` | `SUBSCRIPTION:READ` | `SubscriptionResponse` — the company's active subscription |
| `GET` | `/plans` | `SUBSCRIPTION:READ` | `PlanResponse[]` — all plans with prices and user allowances |
| `POST` | `/change-request` | `SUBSCRIPTION:UPDATE` | `{ "plan": "BASIC" }` → `SubscriptionResponse` with `subscriptionStatus: "PENDING"` awaiting platform-admin approval |

`PlanResponse`:
```json
{ "planName": "BASIC", "companyUsersAccount": 5, "individualUsersAccount": 0,
  "monthlyCost": 30000.00, "quarterlyCost": 80000.00, "annualCost": 300000.00 }
```

`SubscriptionResponse`:
```json
{ "id": "uuid", "subscriptionName": "DEFAULT",
  "subscriptionStatus": "APPROVED", "paymentStatus": "PAID",
  "companyUsersAccount": 2, "individualUsersAccount": 0,
  "monthlyCost": 0.00, "quarterlyCost": 0.00, "annualCost": 0.00,
  "createdAt": "...", "updatedAt": "..." }
```

- `subscriptionName`: `DEFAULT` | `BASIC` | `PRO`. `subscriptionStatus`: `PENDING` | `APPROVED` | `REJECTED`. `paymentStatus`: `UNPAID` | `PAID`.
- `companyUsersAccount` = max active users a `COMPANY` account may have; `individualUsersAccount` = allowance for `INDIVIDUAL` accounts.

---

## 6. Platform Admin — `/api/v1/platform` (all Bearer + `PLATFORM:ADMIN`)

Cross-company management. The `PLATFORM:ADMIN` authority is granted to
users flagged `is_platform_admin` — it bypasses company scoping.

| Method | Path | Result |
|---|---|---|
| `GET` | `/companies` | `CompanyProfileResponse[]` — all companies |
| `GET` | `/companies/{id}` | `CompanyProfileResponse` |
| `PATCH` | `/companies/{id}/status` | `{ "status": "ACTIVE\|DISABLED" }` → `CompanyProfileResponse`; sets `companyStatus`, disabling revokes all company sessions |
| `PATCH` | `/companies/{id}/approval` | `{ "status": "APPROVED\|REJECTED", "reason": "optional, ≤500" }` → `CompanyProfileResponse`; sets `approvalStatus` (business review of COMPANY accounts) |
| `GET` | `/companies/{id}/users` | `UserResponse[]` |
| `GET` | `/users` | `UserResponse[]` — all users, all companies |
| `PATCH` | `/users/{id}/status` | `{ "active": false }` → `UserResponse`; deactivation revokes sessions; cannot self-deactivate |
| `PATCH` | `/users/{id}/platform-admin` | `{ "platformAdmin": true }` → `UserResponse`; grant/revoke; cannot change own flag |
| `GET` | `/subscriptions?status=` | `SubscriptionResponse[]` — all subscriptions; optional `status` filter (`PENDING`, `APPROVED`, `REJECTED`) |
| `PATCH` | `/subscriptions/{id}/status` | `{ "status": "APPROVED\|REJECTED" }` → `SubscriptionResponse`; approves/rejects plan-change requests |
| `PATCH` | `/subscriptions/{id}/payment` | `{ "paymentStatus": "PAID\|UNPAID" }` → `SubscriptionResponse` |
| `PUT` | `/subscription-costs/{costId}` | `{ "annualCost": 0, "monthlyCost": 0, "quarterlyCost": 0 }` → `{ "message": "Subscription cost updated" }` |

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
Register company     POST /companies/register            → multipart; OTP → companyEmail
Verify email         POST /companies/verify-email-otp    → company + DEFAULT subscription + Admin + first user
  └ COMPANY          approvalStatus=PENDING_REVIEW       → platform admin PATCH /platform/companies/{id}/approval
  └ INDIVIDUAL       approvalStatus=APPROVED             → can log in immediately
Login                POST /auth/login                    → tokens (or twoFaRequired)
  └ 2FA              POST /auth/verify-2fa               → tokens
Locked account       POST /auth/request-lockout-otp
                     POST /auth/verify-lockout-otp       → retry /auth/login
Reset password       POST /auth/forgot-password          → OTP
                     POST /auth/verify-reset-otp         (optional check)
                     POST /auth/reset-password           → consumes OTP, revokes sessions
Refresh session      POST /auth/refresh                  → new token pair (rotation)
Change plan          POST /subscriptions/change-request  → PENDING → platform admin PATCH /platform/subscriptions/{id}/status
```

## 8. Security notes

- Passwords: Argon2id, minimum 12 chars. OTPs: 6 digits, HMAC-SHA-256 digest stored, 5-min expiry, max 5 attempts, 60-s resend cooldown.
- Sessions: 30-min idle timeout, 12-hour absolute limit; access TTL 30 min, refresh TTL 7 days.
- Login lockout: 3 failures / 10 min → 30-min lock + OTP-gated unlock. The OTP can be requested and verified while the lock is still active (early unlock).
- Public OTP endpoints are IP rate-limited: `register` 10/hour, `resend-email-otp` 5/10min, `request-lockout-otp` 5/10min, `forgot-password` 5/10min.
- Authentication gating: sessions require `registrationStatus=ACTIVE`, `companyStatus=ACTIVE`, and `approvalStatus=APPROVED` — disabling a company or rejecting/reverting approval blocks all its users' logins and live sessions.
- `X-Forwarded-For` is ignored unless `app.security.trust-proxy-headers=true` — enable it only behind a trusted reverse proxy.
- Rate limits are per-JVM (Bucket4j, in-memory); use a shared store for multi-instance deployments. Restarting the app resets all buckets.
- OTP emails are sent for real in production (Gmail SMTP); use test mailboxes you control when testing registration/lockout/reset flows.

---

## 9. Testing with Postman

1. Create an environment with `baseUrl` = `http://63.182.34.231/api/v1` (or the dev URL) and an empty `token` variable.
2. Call `POST {{baseUrl}}/auth/login`, and in the request's **Tests** tab auto-capture tokens:

```javascript
const r = pm.response.json();
if (r.accessToken) pm.environment.set("token", r.accessToken);
if (r.refreshToken) pm.environment.set("refreshToken", r.refreshToken);
```

3. For all protected endpoints: **Authorization → Type: Bearer Token → `{{token}}`**.
4. Registration/OTP flows send real emails — use an inbox you control and check the spam folder for first-time senders.
