# Finance ERP — Authentication Module API

Base URLs:

- **Production**: `http://63.182.34.231` (AWS Lightsail, nginx reverse proxy → app on 8080)
- **Development**: `http://localhost:8080`

All endpoints are under `/api/v1`.
Interactive docs: `GET /swagger-ui.html` (OpenAPI at `/v3/api-docs`).

## Table of Contents

1. [Conventions](#conventions)
2. [Company Registration](#1-company-registration--apiv1companies)
3. [Authentication](#2-authentication--apiv1auth)
4. [User Management](#3-user-management--apiv1users-all-bearer)
5. [Role Management](#4-role-management--apiv1roles-all-bearer)
6. [Permissions](#5-permissions--apiv1permissions-all-bearer)
7. [Subscriptions](#5b-subscriptions--apiv1subscriptions-all-bearer)
8. [Platform Admin](#6-platform-admin--apiv1platform-all-bearer--platformadmin)
9. [Viewing uploaded files](#7-viewing-uploaded-files-frontend-guide)
10. [Flows](#8-flows)
11. [Security notes](#9-security-notes)
12. [Frontend Integration Guide](#10-frontend-integration-guide)
13. [Testing with Postman](#11-testing-with-postman)

---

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
(PNG/JPEG/PDF, **max 2 MB**, magic bytes verified). Sends a 6-digit OTP to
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
- **No plan/subscription field** — the payload above is complete. On `verify-email-otp` the system auto-creates a `DEFAULT` subscription (`APPROVED`/`PAID`, zero cost). Paid plans are chosen later via `POST /subscriptions/change-request` (section 5b).

### `POST /verify-email-otp` — Public

Verify the email OTP. Atomically creates the company, a `DEFAULT`
subscription (`APPROVED`/`PAID`), the protected `Admin` role, admin user,
credentials, and grants Admin all permissions.

```json
{ "email": "company@example.com", "otp": "123456" }
```

- **200** `CompanyProfileResponse` (see below) with `registrationStatus: "ACTIVE"`.
- **Approval state after verify**: `COMPANY` accounts start `approvalStatus: "PENDING_REVIEW"` until a platform admin approves them; `INDIVIDUAL` accounts are auto-`APPROVED`. A pending/rejected company cannot log in.
- **Default roles**: every company gets `Admin` (all permissions), `Manager` (all except `ROLE_MANAGEMENT`) and `Accountant` (finance pages only) system roles.
- **Default users**: `COMPANY` accounts also ship with invited `Manager` and `Accountant` users — their emails are `+`-aliases of the company email (e.g. `company+manager@example.com`), each receiving an activation OTP. `INDIVIDUAL` accounts stay single-user.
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

All fields optional; only provided fields are submitted.

```json
{ "companyBusinessName": "...", "companyPhoneNumber": "...",
  "country": "...", "region": "...", "district": "...", "companyCurrency": "TZS" }
```

- **202** `ChangeRequestResponse` (`changeType: "PROFILE_UPDATE"`) — profile
  edits are **staged**: nothing is written until a platform admin approves
  the request via `PATCH /platform/change-requests/{id}/review`. The proposed
  values live in the request `payload`.
- Business-type changes are **not** part of this endpoint — use
  `POST /profile/business-type` below.
- **400** `At least one profile field must be provided`.

### `PUT /profile/approval-hierarchy` — `COMPANY_PROFILE:UPDATE`

Configure the internal approval chain used by sensitive requests (currently
`ACCOUNT_DELETION`). Ordered list of the company's role names; position maps
to `approvalStage`: index `0` = `MANAGER` stage, index `1` = `ADMIN` stage.
The platform admin always reviews last and is **not** listed.

```json
{ "roles": ["Manager", "Admin"] }
```

- **202** `ChangeRequestResponse` (`changeType: "APPROVAL_HIERARCHY"`) —
  applies only after platform-admin approval.
- Max 2 entries; every name must be an existing company role.
  `[]` = no internal stages (requests go straight to platform review).
  `["Admin"]` = single internal stage.
- **400** unknown role / duplicate / blank names / more than 2 entries.

### `POST /profile/logo` — `COMPANY_PROFILE:UPDATE`

`multipart/form-data`, part name `file`. Allowed types: PNG, JPEG, WebP.
**Max size: 2 MB.**

- **200** `{ "logoPath": "uploads/logos/<uuid>.png" }`

### `GET /profile/logo` — `COMPANY_PROFILE:READ`

Streams the company logo. **200** `image/*` inline (browser-renderable);
**404** when no logo is uploaded. `logoPath`/`registrationCertificatePath`
are storage references, not URLs — always fetch the file through these
endpoints (see *Viewing files* below).

### `GET /profile/certificate` — `COMPANY_PROFILE:READ`

Streams the registration certificate. **200** `application/pdf` (or image)
inline; **404** when none is stored.

### `POST /profile/certificate` — `COMPANY_PROFILE:UPDATE`

Replace the business registration certificate. `COMPANY` accounts only;
`multipart/form-data`, part name `file`. Allowed types: PDF, PNG, JPEG.
**Max size: 2 MB.**

- **202** `{ "message": "Certificate replacement submitted for platform-admin approval" }`
- The current certificate stays active until a platform admin approves the
  `CERTIFICATE` change request.
- **400** `Individual accounts do not hold a registration certificate`.

### `POST /profile/business-type` — `COMPANY_PROFILE:UPDATE`

Request a business-type change (`COMPANY` ↔ `INDIVIDUAL`). Queued for
platform-admin approval — the current type stays until approved.

`multipart/form-data` parts:

| Part | Required | Notes |
|---|---|---|
| `businessType` | yes | `COMPANY` or `INDIVIDUAL` |
| `certificate` | conditional | **Required** for `INDIVIDUAL → COMPANY` (400 without it); ignored for `COMPANY → INDIVIDUAL` |

- **202** `{ "message": "Business type change submitted for platform-admin approval" }`
- On approval: `COMPANY` gets the uploaded certificate; `INDIVIDUAL` has its
  certificate **cleared**. `approvalStatus` is unchanged (already reviewed).
- **400** `A registration certificate is required to become a COMPANY account`
- **400** `Business type is already X` when unchanged.

### Change company email — two steps, OTP to the NEW address

The email only changes after a 6-digit code sent to the **new** address is
verified — prevents typos and account takeover.

**Step 1** — `POST /profile/email-change/request` — `COMPANY_PROFILE:UPDATE`

```json
{ "newEmail": "new@example.com" }
```

- **202** `{ "message": "A verification code was sent to the new email address" }`
- **400** `This is already the company email`
- **409** `This email address is already in use`

**Step 2** — `POST /profile/email-change/verify` — `COMPANY_PROFILE:UPDATE`

```json
{ "newEmail": "new@example.com", "otp": "123456" }
```

- **200** `CompanyProfileResponse` — email updated
- **400** invalid/expired code (5-min expiry, 5 attempts, 60-s resend cooldown — same rules as all OTPs)
- On success: audit-logged, confirmation emailed to the new address, and a
  security notice emailed to the **old** address.

### `POST /profile/delete-request` — `COMPANY_PROFILE:UPDATE`

Request deletion of the company account.

- **202** `{ "message": "Account deletion request submitted for platform-admin approval" }`
- `COMPANY` accounts follow an **approval hierarchy**: internal stages
  (`MANAGER`, `ADMIN`) then the platform admin (see `approvalStage` in
  `ChangeRequestResponse`). The chain is configured per company via
  `PUT /profile/approval-hierarchy` (default `Manager` → `Admin`); a stage
  with no configured/holder role is skipped automatically. Each internal
  stage must be approved by a user holding that role via
  `POST /profile/change-requests/{id}/review`; the requester cannot approve
  their own stage unless they are the only holder of that role.
- `INDIVIDUAL` accounts skip internal stages (no staff) and go straight to
  platform-admin review.
- On final approval the account is disabled (`companyStatus: DISABLED`) and all
  sessions are revoked. Only one pending change request per company at a time.

### `POST /profile/change-requests/{requestId}/review` — `COMPANY_PROFILE:UPDATE`

Internal (company-side) review for requests that need hierarchical approval.
The caller's role must match the current `approvalStage`:

```json
{ "action": "APPROVE", "reason": "optional, ≤500" }
```

- `action`: `APPROVE` advances the stage (`MANAGER` → `ADMIN` → `PLATFORM`);
  `REJECT` closes the request as `REJECTED` (emailed to the company).
- **200** `ChangeRequestResponse`; **403** wrong role for the stage;
  **409** already at platform review / already decided.

### `GET /profile/change-requests` — `COMPANY_PROFILE:READ`

The company's own change requests (all statuses), newest first →
`ChangeRequestResponse[]`.

### `ChangeRequestResponse`

```json
{ "id": "uuid", "companyId": "uuid", "companyName": "...",
  "changeType": "CERTIFICATE", "newBusinessType": null,
  "hasNewCertificate": true, "status": "PENDING",
  "approvalStage": "MANAGER",
  "requestedByName": "Jane Doe", "reviewedByName": null,
  "reviewedAt": null, "rejectionReason": null,
  "payload": null, "createdAt": "..." }
```

- `changeType`: `CERTIFICATE` | `BUSINESS_TYPE` | `ACCOUNT_DELETION` |
  `PROFILE_UPDATE` | `ROLE_UPDATE` | `APPROVAL_HIERARCHY`.
- `status`: `PENDING` | `APPROVED` | `REJECTED`.
- `approvalStage`: `MANAGER` | `ADMIN` | `PLATFORM` — which approval level the
  request is waiting on (only `ACCOUNT_DELETION` uses internal stages; all
  other types go straight to `PLATFORM`).
- `payload`: JSON string with the proposed change for staged settings
  requests — `UpdateCompanyProfileRequest` fields for `PROFILE_UPDATE`,
  `{ "operation": "CREATE|UPDATE|DELETE|PERMISSIONS", ... }` for `ROLE_UPDATE`,
  `{ "roles": [...] }` for `APPROVAL_HIERARCHY`. `null` for other types.
- `hasNewCertificate` is `true` for `CERTIFICATE` requests (the stored path is
  never exposed). `newBusinessType` is set only for `BUSINESS_TYPE` requests.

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
  "approvalHierarchy": ["Manager", "Admin"],
  "emailVerifiedAt": "2026-12-01T11:50:00Z",
  "createdAt": "2026-12-01T11:45:00Z"
}
```

- `registrationStatus`: `PENDING_VERIFICATION` | `ACTIVE` (email-OTP lifecycle).
- `companyStatus`: `ACTIVE` | `DISABLED` (platform-admin operational switch).
- `approvalStatus`: `PENDING_REVIEW` | `APPROVED` | `REJECTED` (platform-admin review of `COMPANY` accounts).
- `registrationCertificatePath`: `"stored"` when a certificate exists, `null` otherwise — the real path is never exposed.
- `approvalHierarchy`: ordered role names for internal approval stages
  (index 0 = `MANAGER` stage, 1 = `ADMIN`); `[]` = none.
- `applicantNidaNumber` is intentionally excluded (sensitive).

---

## 2. Authentication — `/api/v1/auth`

### `GET /me` — any authenticated user

The logged-in user's own details — use this for the header/profile display;
no special permission needed.

```json
{ "id": "uuid", "firstName": "…", "lastName": "…", "email": "…",
  "phoneNumber": "…", "roleName": "Accountant",
  "companyId": "uuid", "companyBusinessName": "…",
  "twoFaEnabled": true, "platformAdmin": false }
```

### `POST /login` — Public

```json
{ "email": "jane@example.com", "password": "Str0ng!Passw0rd" }
```

- **200** — authenticated:
  ```json
  { "twoFaRequired": false, "accessToken": "...",
    "refreshToken": "...", "expiresAt": "2026-12-01T12:00:00Z",
    "permissions": ["DASHBOARD:READ", ...],
    "user": { "id": "uuid", "firstName": "Jane", "lastName": "Doe",
      "fullName": "Jane Doe", "email": "jane@example.com",
      "roleId": "uuid", "roleName": "Accountant",
      "companyId": "uuid", "companyName": "Finsys Tech Solutions Ltd",
      "businessType": "COMPANY", "active": true, "verified": true,
      "platformAdmin": false, "createdAt": "..." } }
  ```
  `user` is the same `UserProfileResponse` shape returned by `GET /users/me`
  (see section 3) — role, company name and business type are included so the
  frontend can render the profile straight from the login response.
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
| `GET` | `/me` | any authenticated user | → `UserProfileResponse` — own profile incl. role + company |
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
`companyUsersAccount`. `companyUsersAccount: null` means **unlimited** —
the `DEFAULT` plan has no seat cap for `COMPANY` accounts. `INDIVIDUAL`
accounts can never add users (`403` — the registered admin is the only
allowed user). Creation also requires the subscription to be `APPROVED`.

`UserResponse`:
```json
{ "id": "uuid", "firstName": "John", "middleName": null,
  "lastName": "Smith", "email": "john@example.com",
  "phoneNumber": "...", "companyPosition": "...",
  "active": true, "verified": false,
  "roleId": "uuid", "roleName": "Accountant",
  "createdAt": "...", "updatedAt": "..." }
```

`GET /users/me` — intended for the post-login profile fetch; works for every
authenticated user regardless of permissions (unlike `/users` which needs
`USER_MANAGEMENT:READ`). Returns `UserProfileResponse`:
```json
{ "id": "uuid", "firstName": "John", "middleName": null,
  "lastName": "Smith", "fullName": "John Smith",
  "email": "john@example.com", "phoneNumber": "...",
  "country": "...", "region": "...", "district": "...",
  "companyPosition": "Accountant",
  "roleId": "uuid", "roleName": "Accountant",
  "companyId": "uuid", "companyName": "Finsys Tech Solutions Ltd",
  "businessType": "COMPANY",
  "active": true, "verified": true, "platformAdmin": false,
  "createdAt": "..." }
```

---

## 4. Role Management — `/api/v1/roles` (all Bearer)

Reads return live data immediately. **Mutations are staged**: they create a
`ROLE_UPDATE` change request and apply only after a platform admin approves
it via `PATCH /platform/change-requests/{id}/review` — all return
**202** `ChangeRequestResponse` with the proposed change in `payload`.

| Method | Path | Permission | Result |
|---|---|---|---|
| `POST` | `/` | `ROLE_MANAGEMENT:CREATE` | `{ "roleName": "...", "description": "..." }` → **202** `ChangeRequestResponse` (`payload.operation: "CREATE"`) |
| `GET` | `/` | `ROLE_MANAGEMENT:READ` | `RoleResponse[]` (company-scoped) |
| `GET` | `/{id}` | `ROLE_MANAGEMENT:READ` | `RoleResponse` |
| `PUT` | `/{id}` | `ROLE_MANAGEMENT:UPDATE` | `UpdateRoleRequest` → **202** (`payload.operation: "UPDATE"`); system roles cannot be renamed |
| `DELETE` | `/{id}` | `ROLE_MANAGEMENT:DELETE` | **202** (`payload.operation: "DELETE"`); system roles and roles in use cannot be deleted |
| `GET` | `/{id}/permissions` | `ROLE_MANAGEMENT:READ` | `PermissionResponse[]` |
| `PUT` | `/{id}/permissions` | `ROLE_MANAGEMENT:UPDATE` | `{ "permissionIds": ["uuid", ...] }` → **202** (`payload.operation: "PERMISSIONS"`; replaces the set) |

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
  "companyUsersAccount": null, "individualUsersAccount": 0,
  "monthlyCost": 0.00, "quarterlyCost": 0.00, "annualCost": 0.00,
  "companyId": "FIN1234566677", "companyBusinessName": "Finsys Tech Solutions Ltd",
  "createdAt": "...", "updatedAt": "..." }
```

- `subscriptionName`: `DEFAULT` | `BASIC` | `PRO`. `subscriptionStatus`: `PENDING` | `APPROVED` | `REJECTED`. `paymentStatus`: `UNPAID` | `PAID`.
- `companyUsersAccount` = max active users a `COMPANY` account may have (`null` = unlimited — the `DEFAULT` plan); `individualUsersAccount` = allowance for `INDIVIDUAL` accounts.
- `companyId` / `companyBusinessName` identify the owning company (populated on all endpoints, including the platform-admin list).

---

## 6. Platform Admin — `/api/v1/platform` (all Bearer + `PLATFORM:ADMIN`)

Cross-company management. The `PLATFORM:ADMIN` authority is granted to
users flagged `is_platform_admin` — it bypasses company scoping.

| Method | Path | Result |
|---|---|---|
| `GET` | `/companies` | `CompanyProfileResponse[]` — all companies |
| `GET` | `/companies/{id}` | `CompanyProfileResponse` |
| `GET` | `/companies/{id}/logo` | streams the company logo inline (`image/*`); 404 when none |
| `GET` | `/companies/{id}/certificate` | streams the registration certificate inline (`application/pdf`/image); 404 when none |
| `PATCH` | `/companies/{id}/status` | `{ "status": "ACTIVE\|DISABLED" }` → `CompanyProfileResponse`; sets `companyStatus`, disabling revokes all company sessions |
| `PATCH` | `/companies/{id}/approval` | `{ "status": "APPROVED\|REJECTED", "reason": "optional, ≤500" }` → `CompanyProfileResponse`; sets `approvalStatus` (business review of COMPANY accounts). On `APPROVED`, an email is sent to the company's registration email (`companyEmail`) notifying them they can sign in |
| `GET` | `/companies/{id}/users` | `UserResponse[]` |
| `GET` | `/users` | `UserResponse[]` — all users, all companies |
| `GET` | `/change-requests?status=` | `ChangeRequestResponse[]` — company change requests; optional `status` filter (`PENDING`, `APPROVED`, `REJECTED`). `approvalStage` shows where a request sits in the hierarchy |
| `PATCH` | `/change-requests/{id}/review` | `{ "status": "APPROVED\|REJECTED", "reason": "optional, ≤500" }` → `ChangeRequestResponse`; only actionable when `approvalStage` is `PLATFORM` (409 otherwise). Applies the change on approval — certificate swap, business-type change, account deletion (disable + revoke sessions), and staged settings (`PROFILE_UPDATE`, `ROLE_UPDATE`, `APPROVAL_HIERARCHY` payloads) — and emails the company the decision |
| `PATCH` | `/users/{id}/status` | `{ "active": false }` → `UserResponse`; deactivation revokes sessions; cannot self-deactivate |
| `PATCH` | `/users/{id}/platform-admin` | `{ "platformAdmin": true }` → `UserResponse`; grant/revoke; cannot change own flag |
| `GET` | `/subscription-costs` | `SubscriptionCostResponse[]` — `[{ "id", "planName", "monthlyCost", "quarterlyCost", "annualCost", "maxCompanyUsers" }]` (`maxCompanyUsers: null` = unlimited seats; enforced when company users are invited) |
| `GET` | `/subscriptions?status=` | `SubscriptionResponse[]` — all subscriptions; optional `status` filter (`PENDING`, `APPROVED`, `REJECTED`) |
| `PATCH` | `/subscriptions/{id}/status` | `{ "status": "APPROVED\|REJECTED" }` → `SubscriptionResponse`; approves/rejects plan-change requests |
| `PATCH` | `/subscriptions/{id}/payment` | `{ "paymentStatus": "PAID\|UNPAID" }` → `SubscriptionResponse` |
| `POST` | `/subscription-costs` | `{ "planName": "BASIC\|PRO\|DEFAULT", "annualCost": 0, "monthlyCost": 0, "quarterlyCost": 0, "maxCompanyUsers": null }` → **200** `SubscriptionCostResponse`; **409** if the plan already has a cost row |
| `PUT` | `/subscription-costs/{costId}` | `{ "annualCost": 0, "monthlyCost": 0, "quarterlyCost": 0, "maxCompanyUsers": null }` → `{ "message": "Subscription cost updated" }` |
| `DELETE` | `/subscription-costs/{costId}` | → `{ "message": "Subscription cost deleted" }`; **400** for `DEFAULT`; **409** while existing subscriptions reference the plan |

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

## 7. Viewing uploaded files (frontend guide)

`companyLogoPath` / `registrationCertificatePath` are **storage references**,
not URLs — never use them as `<img src>` or `<a href>`. Fetch the bytes
through the file endpoints with the session token, then create an object URL:

```js
async function loadCompanyFile(kind /* 'logo' | 'certificate' */) {
  const res = await fetch(`/api/v1/companies/profile/${kind}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.ok ? URL.createObjectURL(await res.blob()) : null; // 404 = no file
}
img.src = await loadCompanyFile('logo');
```

Platform admins use `/api/v1/platform/companies/{companyId}/logo` and
`.../certificate` the same way. Responses are `Content-Disposition: inline`
for images/PDFs (render in browser); other types download. All file access
requires authentication — there are no public file URLs.

## 8. Flows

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
Change company email POST /companies/profile/email-change/request → OTP → new email
                     POST /companies/profile/email-change/verify  → applies change
Change plan          POST /subscriptions/change-request  → PENDING → platform admin PATCH /platform/subscriptions/{id}/status
Sensitive changes    POST /companies/profile/business-type (multipart: businessType + certificate)
                     / POST /companies/profile/certificate
                     / POST /companies/profile/delete-request
                     → ACCOUNT_DELETION: internal hierarchy MANAGER → ADMIN
                       via POST /companies/profile/change-requests/{id}/review
                     → PENDING → platform admin PATCH /platform/change-requests/{id}/review
```

## 9. Security notes

- Passwords: Argon2id, minimum 12 chars. OTPs: 6 digits, HMAC-SHA-256 digest stored, 5-min expiry, max 5 attempts, 60-s resend cooldown.
- Sessions: 30-min idle timeout, 12-hour absolute limit; access TTL 30 min, refresh TTL 7 days.
- Login lockout: 3 failures / 10 min → 30-min lock + OTP-gated unlock. The OTP can be requested and verified while the lock is still active (early unlock).
- Public OTP endpoints are IP rate-limited: `register` 10/hour, `resend-email-otp` 5/10min, `request-lockout-otp` 5/10min, `forgot-password` 5/10min.
- Authentication gating: sessions require `registrationStatus=ACTIVE`, `companyStatus=ACTIVE`, and `approvalStatus=APPROVED` — disabling a company or rejecting/reverting approval blocks all its users' logins and live sessions.
- `X-Forwarded-For` is ignored unless `app.security.trust-proxy-headers=true` — enable it only behind a trusted reverse proxy.
- Rate limits are per-JVM (Bucket4j, in-memory); use a shared store for multi-instance deployments. Restarting the app resets all buckets.
- OTP emails are sent for real in production (Gmail SMTP); use test mailboxes you control when testing registration/lockout/reset flows.

---

## 10. Frontend Integration Guide

### Quick start

```text
1. POST /companies/register        (multipart — company signup, sends OTP)
2. POST /companies/verify-email-otp → company created (COMPANY → PENDING_REVIEW,
                                     INDIVIDUAL → APPROVED)
3. POST /auth/login                → { accessToken, refreshToken, user, permissions }
4. Render UI from response.user (roleName, companyName, businessType)
   and gate menus via response.permissions
```

### Tokens & session handling

- `accessToken` — opaque bearer token, **30-min** lifetime. Send as
  `Authorization: Bearer <accessToken>` on every protected call.
- `refreshToken` — **7-day** lifetime, single-use rotation.
- On **401** from any protected endpoint: call `POST /auth/refresh` once with
  the stored `refreshToken`, store the new pair, retry the original request.
  If refresh also returns 401/400 → clear storage and redirect to login.
- `POST /auth/logout` revokes the current session; `POST /auth/logout-all`
  revokes every session of the user.
- Store tokens in `localStorage`/`sessionStorage` (or memory + refresh cookie
  if you prefer); never log them.

### Profile & role display

The login response already contains everything needed for the header/sidebar:

```json
"user": { "fullName": "...", "roleName": "Accountant",
          "companyName": "...", "businessType": "COMPANY", ... }
```

For a fresh fetch later (e.g. after role change), call `GET /auth/me` —
returns the caller's own details (`roleName`, `companyBusinessName`,
`twoFaEnabled`, `platformAdmin`) with no special permission. `GET /users/me`
returns the fuller `UserProfileResponse` (same permission-free access).

### Permission-based UI

- `permissions` in the login response is a flat array like
  `["USER_MANAGEMENT:READ", "DASHBOARD:READ"]` — use it to show/hide menus.
- `GET /permissions/my-permissions` returns the same list for the current
  session (useful after a role change without re-login).
- `GET /permissions/grouped` returns the full catalogue grouped by page —
  use it to build the role-permission admin screen.
- A `403` response means the user lacks that permission — hide the feature,
  don't retry.

### Multipart requests (registration, logo, certificate, business-type)

Use `FormData` — do **not** set `Content-Type` manually (the browser adds the
boundary). `POST /companies/profile/business-type` takes a `businessType`
text part plus an optional `certificate` file part (required for
INDIVIDUAL → COMPANY).

```javascript
const fd = new FormData();
fd.append("data", new Blob([JSON.stringify(payload)], { type: "application/json" }));
// certificate only for businessType === "COMPANY":
fd.append("certificate", fileInput.files[0]);
await fetch(`${BASE}/companies/register`, { method: "POST", body: fd });
```

### Enum reference

| Field | Values |
|---|---|
| `businessType` | `COMPANY`, `INDIVIDUAL` |
| `registrationStatus` | `PENDING_VERIFICATION`, `ACTIVE` |
| `companyStatus` | `ACTIVE`, `DISABLED` |
| `approvalStatus` | `PENDING_REVIEW`, `APPROVED`, `REJECTED` |
| `subscriptionName` | `DEFAULT`, `BASIC`, `PRO` |
| `subscriptionStatus` | `PENDING`, `APPROVED`, `REJECTED` |
| `paymentStatus` | `UNPAID`, `PAID` |
| `approvalStage` (change requests) | `MANAGER`, `ADMIN`, `PLATFORM` |

### CORS

Browser origins are allow-listed via `CORS_ALLOWED_ORIGINS` (comma-separated).
Defaults cover `localhost:3000` and `localhost:5173` — **the production
frontend domain must be added to this env var on the server** or browser
calls will be blocked.

---

## 11. Testing with Postman

1. Create an environment with `baseUrl` = `http://63.182.34.231/api/v1` (or the dev URL) and an empty `token` variable.
2. Call `POST {{baseUrl}}/auth/login`, and in the request's **Tests** tab auto-capture tokens:

```javascript
const r = pm.response.json();
if (r.accessToken) pm.environment.set("token", r.accessToken);
if (r.refreshToken) pm.environment.set("refreshToken", r.refreshToken);
```

3. For all protected endpoints: **Authorization → Type: Bearer Token → `{{token}}`**.
4. Registration/OTP flows send real emails — use an inbox you control and check the spam folder for first-time senders.
