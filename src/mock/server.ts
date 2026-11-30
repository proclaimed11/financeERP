// A fake backend that runs inside the browser. src/api/client.ts sends every request here instead of the
// network, and this answers with the same shapes the Spring API used to. Data is in memory only, so a page
// refresh resets it to ./seed.ts. Demo accounts and codes: see DEMO_PASSWORD / DEMO_CODE in ./seed.ts.
import { createSeed, DEMO_CODE, type Row } from './seed'

export type MockRequest = { method: string; url: string; body: unknown; token: string | null; isPublic: boolean }
export type MockResponse = { status: number; body: unknown }

let db = createSeed()
/** puts the demo data back to its starting state */
export const resetMockData = () => {
  db = createSeed()
}

/* ---------- small helpers ---------- */

type Obj = Record<string, unknown>
const rec = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const str = (v: unknown) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v))
const num = (v: unknown) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const now = () => new Date().toISOString().slice(0, 19)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const ok = (body: unknown, status = 200): MockResponse => ({ status, body: clone(body) })
const done = (message: string, data?: unknown): MockResponse => ok({ success: true, message, ...(data === undefined ? {} : { data }) })
const fail = (status: number, message: string): MockResponse => ({ status, body: { success: false, message } })

const table = (name: string): Row[] => (db.tables[name] ??= [])
const byId = (name: string, id: number | null) => table(name).find((r) => r.id === id)
const nextId = (name: string) => table(name).reduce((max, r) => Math.max(max, r.id), 0) + 1
const insert = (name: string, row: Obj): Row => {
  const saved = { ...row, id: nextId(name) } as Row
  table(name).push(saved)
  return saved
}

// the pages send links as { applicant: { id } } and applicantId; only the id is stored
const LINKS = ['applicant', 'application', 'collateral', 'guarantor', 'hierarchy', 'loanOfficer', 'approvePolicy', 'role', 'approvalLevel']
function normalize(body: unknown): Obj {
  const out = { ...rec(body) }
  for (const key of LINKS) {
    const v = rec(out[key])
    if ('id' in v) {
      if (out[`${key}Id`] === undefined || out[`${key}Id`] === null) out[`${key}Id`] = v.id
      delete out[key]
    }
  }
  return out
}

/* ---------- users and sessions ---------- */

const roleOf = (u: Row) => byId('roles', num(u.roleId))
const roleName = (u: Row) => str(roleOf(u)?.name) || null

// what the API shows of a user: never the password, the role name included
const publicUser = (u: Row) => {
  const { password: _hidden, ...rest } = u
  void _hidden
  const role = roleOf(u)
  return { ...rest, role: role ? { id: role.id, name: role.name } : null }
}

const tokenFor = (u: Row) => `demo-token.${u.id}.${Math.random().toString(36).slice(2, 10)}`
function userOfToken(token: string | null): Row | undefined {
  const match = /^demo-token\.(\d+)\./.exec(token ?? '')
  const user = match ? byId('users', Number(match[1])) : undefined
  return user && user.isActive !== false ? user : undefined
}

const permissionsOf = (roleId: number | null) => {
  const ids = new Set(roleId === null ? [] : (db.rolePermissions[roleId] ?? []))
  return table('permissions').filter((p) => ids.has(p.id))
}

const loginAnswer = (u: Row) => {
  u.lastLoginAt = now()
  audit(u.id, 'LOGIN', 'SESSION', null, null, null)
  return ok({
    success: true,
    message: 'Login successful',
    userId: u.id,
    username: u.username,
    firstName: u.firstName,
    middleName: u.middleName,
    lastName: u.lastName,
    email: u.email,
    role: roleName(u),
    token: tokenFor(u),
    permissions: permissionsOf(num(u.roleId)),
  })
}

/* ---------- audit trail ---------- */

const ENTITY: Record<string, string> = {
  users: 'USER',
  roles: 'ROLE',
  applicants: 'APPLICANT',
  'loan-applications': 'LOAN_APPLICATION',
  loans: 'LOAN',
  'approval-hierarchys': 'APPROVAL_HIERARCHY',
  'approval-levels': 'APPROVAL_LEVEL',
  guarantors: 'GUARANTOR',
  collaterals: 'COLLATERAL',
  'member-accounts': 'MEMBER_ACCOUNT',
  'existing-debts': 'EXISTING_DEBT',
  'financial-profiles': 'FINANCIAL_PROFILE',
  'applicant-documents': 'APPLICANT_DOCUMENT',
}

function audit(userId: number | null, action: string, entityType: string, entityId: number | null, oldValues: unknown, newValues: unknown) {
  const text = (v: unknown) => (v === null || v === undefined ? null : JSON.stringify(v, (k, x) => (k === 'password' ? undefined : x)))
  insert('audit-logs', { userId, action, entityType, entityId, oldValues: text(oldValues), newValues: text(newValues), ipAddress: '127.0.0.1', createdAt: now() })
}

/* ---------- applicants ---------- */

const SAMPLE_FILE = '/uploads/sample-document.svg'

function setApplicantStatus(a: Row, status: string, by: number | null, remarks: string) {
  const old = str(a.status) || null
  a.status = status
  insert('applicant-status-historys', { applicantId: a.id, oldStatus: old, newStatus: status, changedBy: by, remarks, changedAt: now() })
}

const applicantNo = () => `APP-${Date.now()}`

// NIDA (+ TIN) and the ID scan from the registration form; files are not uploaded, so the sample file stands in
function saveIdentity(a: Row, b: Obj) {
  if (b.nationality !== undefined) a.nationality = b.nationality
  if (b.occupation !== undefined) a.occupation = b.occupation
  insert('applicant-identifications', { applicantId: a.id, idType: 'NIDA', idNumber: str(b.nidaNumber), documentPath: SAMPLE_FILE, verified: false, verifiedAt: null, verifiedBy: null })
  if (str(b.tinNumber)) insert('applicant-identifications', { applicantId: a.id, idType: 'TIN', idNumber: str(b.tinNumber), documentPath: SAMPLE_FILE, verified: false, verifiedAt: null, verifiedBy: null })
  insert('applicant-documents', {
    applicantId: a.id, documentType: 'ID_SCAN', fileName: str(b.idScanFileName) || 'id-scan.svg', filePath: SAMPLE_FILE,
    mimeType: str(b.idScanMimeType) || 'image/svg+xml', uploadedAt: now(), uploadedBy: null, verified: false,
  })
}

const PERSONAL = ['firstName', 'middleName', 'lastName', 'gender', 'dateOfBirth', 'phone', 'email', 'isReturning'] as const
const ADDRESS = ['address', 'locationName', 'locationPin'] as const
const pickFields = (b: Obj, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]))
const stepAnswer = (a: Row, message: string) => done(message, { id: a.id, applicantNo: a.applicantNo, status: a.status })

function onboarding(method: string, parts: string[], b: Obj, user: Row | undefined): MockResponse | null {
  const [step, sub] = parts
  const by = user?.id ?? null

  if (method === 'POST' && step === 'register') {
    const a = insert('applicants', { applicantNo: applicantNo(), ...pickFields(b, [...PERSONAL, ...ADDRESS]), nationality: b.nationality, occupation: b.occupation, status: null, createdAt: now() })
    saveIdentity(a, b)
    setApplicantStatus(a, 'PENDING_OTP', by, 'Registered')
    audit(by, 'CREATE', 'APPLICANT', a.id, null, { firstName: a.firstName, lastName: a.lastName })
    return stepAnswer(a, 'Applicant registered. Verify the phone/email with the OTP next.')
  }
  if (method === 'POST' && step === 'personal-details') {
    const existing = byId('applicants', num(b.applicantId))
    if (existing) {
      Object.assign(existing, pickFields(b, PERSONAL))
      return stepAnswer(existing, 'Personal details saved')
    }
    const a = insert('applicants', { applicantNo: applicantNo(), ...pickFields(b, PERSONAL), nationality: '', status: null, createdAt: now() })
    setApplicantStatus(a, 'PERSONAL_DETAILS', by, 'Personal details saved')
    audit(by, 'CREATE', 'APPLICANT', a.id, null, { firstName: a.firstName, lastName: a.lastName })
    return stepAnswer(a, 'Personal details saved')
  }
  if (method === 'POST' && step === 'address-details') {
    const a = byId('applicants', num(b.applicantId))
    if (!a) return fail(404, 'Applicant not found')
    Object.assign(a, pickFields(b, ADDRESS))
    if (a.status === 'PERSONAL_DETAILS') setApplicantStatus(a, 'ADDRESS_DETAILS', by, 'Address saved')
    return stepAnswer(a, 'Address details saved')
  }
  if (method === 'POST' && step === 'identification' && sub === 'verify') {
    const row = byId('applicant-identifications', num(b.identificationId))
    if (!row) return fail(404, 'Identification not found')
    Object.assign(row, { verified: true, verifiedAt: now(), verifiedBy: num(b.verifiedBy) ?? by })
    return done('Identification verified')
  }
  if (method === 'POST' && step === 'identification') {
    const a = byId('applicants', num(b.applicantId))
    if (!a) return fail(404, 'Applicant not found')
    saveIdentity(a, b)
    setApplicantStatus(a, 'PENDING_OTP', by, 'Identification saved')
    return stepAnswer(a, 'Identification saved. Send the OTP next.')
  }
  if (method === 'POST' && step === 'otp' && sub === 'send') {
    const a = byId('applicants', num(b.applicantId))
    if (!a) return fail(404, 'Applicant not found')
    return done(`A verification code was sent to ${str(b.destination) || str(a.email)}. Demo code: ${DEMO_CODE}`)
  }
  if (method === 'POST' && step === 'otp' && sub === 'verify') {
    const a = byId('applicants', num(b.applicantId))
    if (!a) return fail(404, 'Applicant not found')
    if (str(b.code) !== DEMO_CODE) return fail(400, `Invalid or expired code (demo code is ${DEMO_CODE})`)
    if (a.status === 'PENDING_OTP') setApplicantStatus(a, 'PENDING_KYC', null, 'Phone/email verified with OTP')
    return done('OTP verified, the applicant is now waiting for KYC review')
  }
  if (method === 'POST' && step === 'kyc' && sub === 'decision') {
    const a = byId('applicants', num(b.applicantId))
    if (!a) return fail(404, 'Applicant not found')
    const approved = str(b.status).toUpperCase() === 'APPROVED'
    const expires = new Date()
    expires.setFullYear(expires.getFullYear() + 1)
    const k = insert('kyc-verifications', {
      applicantId: a.id, status: approved ? 'APPROVED' : 'REJECTED', verificationType: 'FULL_KYC', remarks: str(b.remarks),
      verifiedBy: num(b.verifiedBy) ?? by, verifiedAt: now(), createdAt: now(), expiresAt: approved ? expires.toISOString().slice(0, 19) : null,
    })
    setApplicantStatus(a, approved ? 'KYC_APPROVED' : 'REJECTED', by, str(b.remarks) || (approved ? 'KYC approved' : 'KYC rejected'))
    if (approved) table('applicant-documents').filter((d) => d.applicantId === a.id).forEach((d) => (d.verified = true))
    audit(by, approved ? 'APPROVE' : 'REJECT', 'APPLICANT', a.id, null, { kyc: k.status })
    return done(`KYC ${approved ? 'approved' : 'rejected'}`, { id: k.id, status: k.status, expiresAt: k.expiresAt })
  }
  if (method === 'POST' && step === 'kyc' && sub === 'check-returning') {
    const a = byId('applicants', num(parts[2]))
    if (!a) return fail(404, 'Applicant not found')
    const valid = table('kyc-verifications')
      .filter((k) => k.applicantId === a.id && k.status === 'APPROVED' && str(k.expiresAt) > now())
      .sort((x, y) => str(y.expiresAt).localeCompare(str(x.expiresAt)))[0]
    if (!valid) return fail(200, 'No valid existing KYC found; full KYC required')
    const k = insert('kyc-verifications', { applicantId: a.id, status: 'APPROVED', verificationType: 'RETURNING_CHECK', remarks: 'Existing KYC still valid', verifiedBy: by, verifiedAt: now(), createdAt: now(), expiresAt: valid.expiresAt })
    setApplicantStatus(a, 'KYC_APPROVED', by, 'Returning applicant, existing KYC still valid')
    return done('Valid existing KYC found', { id: k.id, status: 'APPROVED', expiresAt: k.expiresAt })
  }
  if (method === 'GET' && sub === 'status') {
    const a = byId('applicants', num(step))
    if (!a) return fail(404, 'Applicant not found')
    return ok(a)
  }
  return null
}

/* ---------- loan applications ---------- */

function setApplicationStatus(app: Row, status: string, by: number | null, remarks = '') {
  const old = str(app.status) || null
  app.status = status
  app.updatedAt = now()
  insert('application-status-historys', { applicationId: app.id, oldStatus: old, newStatus: status, changedBy: by, remarks, changedAt: now() })
}

// the same rule as the pages: its own hierarchy when active, else the default one, only active levels in order
function chainOf(app: Row): Row[] {
  const hierarchies = table('approval-hierarchys').filter((h) => h.isActive !== false)
  const h =
    hierarchies.find((x) => x.id === num(app.approvePolicyId)) ?? hierarchies.find((x) => x.isDefault === true) ?? hierarchies[0]
  if (!h) return []
  return table('approval-levels')
    .filter((l) => l.hierarchyId === h.id && l.isActive !== false)
    .sort((a, b) => Number(a.levelNo) - Number(b.levelNo))
}

const PROGRESS_FIELDS = ['currentStage', 'loanOfficerId', 'requestedAmount', 'interestMethod', 'interestRate', 'tenure', 'penaltyRate', 'guarantorRequired', 'collateralRequired', 'creditAssessmentRequired', 'approvePolicyId']

function loanApplications(method: string, parts: string[], query: URLSearchParams, b: Obj, user: Row | undefined): MockResponse | null {
  const by = user?.id ?? null
  const [first, action] = parts

  if (method === 'POST' && first === 'start') {
    const applicant = byId('applicants', num(b.applicantId))
    if (!applicant) return fail(404, 'Applicant not found')
    if (applicant.status !== 'KYC_APPROVED') return fail(400, 'The applicant must pass KYC before applying for a loan')
    const app = insert('loan-applications', {
      applicationNo: `LA-${new Date().getFullYear()}-${String(nextId('loan-applications')).padStart(4, '0')}`,
      applicantId: applicant.id, loanOfficerId: num(b.loanOfficerId) ?? by, requestedAmount: null, interestMethod: null, interestRate: null,
      tenure: null, penaltyRate: null, guarantorRequired: false, collateralRequired: false, creditAssessmentRequired: true,
      status: null, currentStage: 'APPLICANT', finalized: false, approvePolicyId: null, createdAt: now(), updatedAt: now(), submittedAt: null,
    })
    setApplicationStatus(app, 'DRAFT', by, 'Application started')
    audit(by, 'CREATE', 'LOAN_APPLICATION', app.id, null, { applicantId: app.applicantId })
    return done('Loan application started', app)
  }
  if (method === 'GET' && first === 'latest') {
    const applicantId = num(query.get('applicantId'))
    const draft = table('loan-applications')
      .filter((a) => a.applicantId === applicantId && !a.finalized && a.status === 'DRAFT')
      .sort((x, y) => str(y.updatedAt).localeCompare(str(x.updatedAt)))[0]
    return draft ? done('In-progress application found', draft) : fail(404, 'No in-progress application found')
  }

  const app = byId('loan-applications', num(first))
  if (!app || !action) return null

  if (method === 'PUT' && action === 'progress') {
    if (app.finalized) return fail(400, 'This application is already submitted')
    for (const k of PROGRESS_FIELDS) if (b[k] !== undefined) app[k] = b[k]
    app.updatedAt = now()
    return done('Progress saved', app)
  }
  if (method === 'POST' && action === 'finalize') {
    if (app.finalized) return fail(400, 'This application is already submitted')
    Object.assign(app, { finalized: true, currentStage: 'SUBMITTED', submittedAt: now() })
    setApplicationStatus(app, 'SUBMITTED', by, 'Submitted for credit assessment')
    return done('Application submitted', app)
  }
  return null
}

function origination(method: string, parts: string[], b: Obj, user: Row | undefined): MockResponse | null {
  // parts: applications/{id}/...
  if (parts[0] !== 'applications') return null
  const app = byId('loan-applications', num(parts[1]))
  if (!app) return fail(404, 'Loan application not found')
  const by = user?.id ?? null
  const [, , what, childId, step] = parts

  if (method === 'GET' && what === 'workflow') {
    const levels = table('approval-levels')
    return done('Workflow', {
      application: app,
      creditAssessments: table('credit-assessments').filter((c) => c.applicationId === app.id),
      approvals: table('approvals')
        .filter((a) => a.applicationId === app.id)
        .map((a) => ({ ...a, levelNo: levels.find((l) => l.id === a.approvalLevelId)?.levelNo ?? null })),
      contract: null,
      loan: table('loans').find((l) => l.applicationId === app.id) ?? null,
      statusHistory: table('application-status-historys').filter((h) => h.applicationId === app.id),
    })
  }

  if (method === 'POST' && what === 'credit-assessment') {
    if (app.status !== 'SUBMITTED') return fail(400, 'Only a submitted application can be assessed')
    const guarantors = table('guarantors').filter((g) => g.applicationId === app.id && g.isActive !== false)
    if (app.guarantorRequired && (guarantors.length === 0 || guarantors.some((g) => g.status !== 'VERIFIED')))
      return fail(400, 'Every guarantor must be verified before the credit assessment')
    const assets = table('collaterals').filter((c) => c.applicationId === app.id)
    if (app.collateralRequired && (assets.length === 0 || assets.some((c) => c.status !== 'VERIFIED')))
      return fail(400, 'Every collateral must be verified before the credit assessment')

    const income = num(b.income)
    const expenses = num(b.expenses)
    const cashFlow = income !== null && expenses !== null ? income - expenses : null
    const debt = table('existing-debts')
      .filter((d) => d.applicantId === app.applicantId && d.status !== 'CLOSED')
      .reduce((s, d) => s + (num(d.outstandingAmount) ?? 0), 0)
    const decision = cashFlow === null || (cashFlow > 0 && b.hasPendingPayments !== true) ? 'APPROVE' : 'REJECT'
    insert('credit-assessments', {
      applicationId: app.id, income, expenses, cashFlow, totalExistingDebt: debt, hasPendingPayments: b.hasPendingPayments === true,
      decision, assessmentNotes: str(b.notes), assessedBy: num(b.assessedBy) ?? by, assessedAt: now(),
    })
    setApplicationStatus(app, decision === 'APPROVE' ? 'CREDIT_APPROVED' : 'REJECTED', by, `Credit assessment: ${decision}`)
    return done(`Credit assessment recorded: ${decision}`, { decision, cashFlow })
  }

  if (method === 'POST' && (what === 'approve' || what === 'reject')) {
    if (app.status !== 'CREDIT_APPROVED' && app.status !== 'PENDING_APPROVAL') return fail(400, 'This application is not waiting for approval')
    const decided = table('approvals').filter((a) => a.applicationId === app.id)
    const chain = chainOf(app)
    const current = chain.find((l) => !decided.some((d) => d.approvalLevelId === l.id))
    if (!current) return fail(400, 'Every approval level has already decided')
    const approver = byId('users', num(b.approverId)) ?? user
    const role = approver ? roleName(approver) : null
    if (role !== current.requiredRole && role !== 'Admin')
      return fail(403, `Level ${current.levelNo} "${current.levelName}" needs the ${current.requiredRole} role`)

    const approve = what === 'approve'
    insert('approvals', { applicationId: app.id, approvalLevelId: current.id, decision: approve ? 'APPROVED' : 'REJECTED', approverId: approver?.id ?? null, comments: str(b.comments), decidedAt: now() })
    const remaining = chain.filter((l) => l.id !== current.id && !decided.some((d) => d.approvalLevelId === l.id))
    const next = !approve ? 'REJECTED' : remaining.length > 0 ? 'PENDING_APPROVAL' : 'APPROVED'
    setApplicationStatus(app, next, by, `${current.levelName}: ${approve ? 'approved' : 'rejected'}`)
    audit(by, approve ? 'APPROVE' : 'REJECT', 'LOAN_APPLICATION', app.id, null, { level: current.levelName, status: next })
    return done(approve ? `Approved at level ${current.levelNo}` : 'Application rejected')
  }

  if (method === 'POST' && what === 'guarantors') {
    const g = byId('guarantors', num(childId))
    if (!g || g.applicationId !== app.id) return fail(404, 'Guarantor not found')
    if (step === 'otp' && parts[5] === 'send') {
      if (!str(g.email)) return fail(400, 'Add an email address for this guarantor first')
      return done(`A verification code was sent to ${str(g.email)}. Demo code: ${DEMO_CODE}`)
    }
    if (step === 'otp' && parts[5] === 'verify') {
      if (str(b.code) !== DEMO_CODE) return fail(400, `Invalid or expired code (demo code is ${DEMO_CODE})`)
      g.status = 'VERIFIED'
      insert('guarantor-verifications', { guarantorId: g.id, idVerified: true, exposureVerified: true, remarks: str(b.remarks), verifiedBy: num(b.verifiedBy) ?? by, verifiedAt: now() })
      return done('Guarantor verified')
    }
  }

  if (method === 'POST' && what === 'collaterals' && step === 'verify') {
    const c = byId('collaterals', num(childId))
    if (!c || c.applicationId !== app.id) return fail(404, 'Collateral not found')
    const verified = b.ownershipVerified === true && b.existingPledgeVerified === true
    insert('collateral-verifications', { collateralId: c.id, ownershipVerified: b.ownershipVerified === true, existingPledgeVerified: b.existingPledgeVerified === true, remarks: str(b.remarks), verifiedBy: num(b.verifiedBy) ?? by, verifiedAt: now() })
    c.status = verified ? 'VERIFIED' : 'PENDING'
    return done(verified ? 'Collateral verified' : 'Verification saved, collateral not yet verified')
  }
  return null
}

/* ---------- generic CRUD, like the Spring raw endpoints ---------- */

const show = (name: string, row: Row) => (name === 'users' ? publicUser(row) : row)

function crud(method: string, name: string, idText: string | undefined, b: Obj, user: Row | undefined): MockResponse | null {
  if (!(name in db.tables)) return null
  const rows = table(name)
  const by = user?.id ?? null
  const id = num(idText)
  if (idText !== undefined && id === null) return null

  if (method === 'GET' && id === null) return ok(rows.map((r) => show(name, r)))
  if (method === 'GET') {
    const row = byId(name, id)
    return row ? ok(show(name, row)) : fail(404, 'Record not found')
  }

  if (method === 'POST' && id === null) {
    const body = normalize(b)
    if (name === 'users') {
      if (rows.some((u) => str(u.email).toLowerCase() === str(body.email).toLowerCase())) return fail(409, 'A user with this email already exists')
      body.password = str(body.passwordHash) || 'demo1234'
      delete body.passwordHash
    }
    if (name === 'roles' && rows.some((r) => str(r.name).toLowerCase() === str(body.name).toLowerCase())) return fail(409, 'A role with this name already exists')
    if (name === 'applicant-documents' || name === 'collateral-documents') body.filePath = SAMPLE_FILE
    if (name === 'guarantors' && body.isActive === undefined) body.isActive = true
    if (body.createdAt === undefined) body.createdAt = now()
    delete body.id
    const row = insert(name, body)
    if (ENTITY[name]) audit(by, 'CREATE', ENTITY[name], row.id, null, row)
    if (name === 'roles') db.rolePermissions[row.id] = []
    return ok(show(name, row), 201)
  }

  const row = byId(name, id)
  if (!row) return fail(404, 'Record not found')

  if (method === 'PUT') {
    const before = { ...row }
    const body = normalize(b)
    if (name === 'users') {
      if (str(body.passwordHash)) body.password = body.passwordHash
      delete body.passwordHash
    }
    if (name === 'roles' && row.isSys && str(body.name) && body.name !== row.name) return fail(400, 'A system role cannot be renamed')
    Object.assign(row, body, { id: row.id })
    if (ENTITY[name]) audit(by, 'UPDATE', ENTITY[name], row.id, before, row)
    return ok(show(name, row))
  }

  if (method === 'DELETE') {
    if (name === 'users' && row.id === by) return fail(400, 'You cannot delete your own account')
    if (name === 'roles') {
      if (row.isSys) return fail(400, 'A system role cannot be deleted')
      if (table('users').some((u) => u.roleId === row.id)) return fail(400, 'Users still have this role, move them to another role first')
    }
    if (name === 'guarantors') {
      row.isActive = false // soft delete, like the real API
    } else {
      rows.splice(rows.indexOf(row), 1)
    }
    if (ENTITY[name]) audit(by, 'DELETE', ENTITY[name], row.id, row, null)
    return done('Deleted')
  }
  return null
}

/* ---------- the router ---------- */

function route(req: MockRequest): MockResponse {
  const url = new URL(req.url, 'http://demo.local')
  const parts = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean)
  const method = req.method.toUpperCase()
  const b = rec(req.body)
  const user = userOfToken(req.token)

  // a protected call without a valid session is a 401, which signs the user out
  if (!req.isPublic && !user) return fail(401, 'Unauthorized or session expired')

  const [head, ...rest] = parts

  /* auth */
  if (head === 'auth') {
    const action = rest.join('/')
    if (action === 'login') {
      const u = table('users').find((x) => str(x.email).toLowerCase() === str(b.email).toLowerCase())
      if (!u || u.password !== b.password) return fail(401, 'Invalid email or password')
      if (u.isActive === false) return fail(403, 'This account is disabled. Contact your administrator.')
      if (u.isTwoFactorEnabled)
        return ok({ success: true, message: `A 2FA code was sent to ${str(u.email)}. Demo code: ${DEMO_CODE}`, requiresTwoFactor: true, twoFactorToken: `2fa.${u.id}`, userId: u.id, username: u.username })
      return loginAnswer(u)
    }
    if (action === 'verify-2fa') {
      const u = byId('users', num(/^2fa\.(\d+)$/.exec(str(b.twoFactorToken))?.[1]))
      if (!u) return fail(401, 'The two-factor session has expired, sign in again')
      if (str(b.code) !== DEMO_CODE) return fail(401, `Invalid 2FA code (demo code is ${DEMO_CODE})`)
      return loginAnswer(u)
    }
    if (action === 'forgot-password') return done(`If that email is registered, a reset code was sent. Demo code: ${DEMO_CODE}`)
    if (action === 'reset-password') {
      const u = table('users').find((x) => str(x.email).toLowerCase() === str(b.email).toLowerCase())
      if (!u || str(b.code) !== DEMO_CODE) return fail(400, `Invalid or expired code (demo code is ${DEMO_CODE})`)
      if (str(b.newPassword).length < db.settings.minPasswordLength) return fail(400, `Password must be at least ${db.settings.minPasswordLength} characters`)
      u.password = str(b.newPassword)
      return done('Password reset. You can sign in with the new password.')
    }
    if (action === 'logout') return done('Logged out')
    if (action === '2fa/toggle' && user) {
      user.isTwoFactorEnabled = b.enabled === true
      return done(`Two-factor authentication ${b.enabled ? 'enabled' : 'disabled'}`)
    }
  }

  /* security settings and audit */
  if (head === 'security' && rest[0] === 'settings') {
    if (method === 'PUT') Object.assign(db.settings, pickFields(b, Object.keys(db.settings)))
    return done('Security settings', db.settings)
  }
  if (head === 'audit-logs' && method === 'GET') {
    const logs = [...table('audit-logs')].sort((x, y) => str(y.createdAt).localeCompare(str(x.createdAt)))
    if (rest[0] === 'summary') {
      const count = (key: string) => logs.reduce<Record<string, number>>((m, l) => ((m[str(l[key])] = (m[str(l[key])] ?? 0) + 1), m), {})
      return done('Audit summary', { totalLogs: logs.length, byAction: count('action'), byEntityType: count('entityType') })
    }
    return done('Audit logs', logs)
  }

  /* roles and permissions */
  if (head === 'roles' && rest[1] === 'permissions') {
    const roleId = num(rest[0])
    if (roleId === null || !byId('roles', roleId)) return fail(404, 'Role not found')
    if (method === 'PUT') {
      db.rolePermissions[roleId] = (Array.isArray(req.body) ? req.body : []).map(Number).filter((n) => !Number.isNaN(n))
      audit(user?.id ?? null, 'UPDATE', 'ROLE', roleId, null, { permissions: db.rolePermissions[roleId].length })
      return done('Permissions saved')
    }
    return ok(permissionsOf(roleId))
  }

  /* approval hierarchy helpers */
  if (head === 'approval-hierarchys' && method === 'GET') {
    if (rest[0] === 'default') {
      const list = table('approval-hierarchys')
      const h = list.find((x) => x.isDefault && x.isActive !== false) ?? list.find((x) => x.isActive !== false)
      return h ? done('Default hierarchy', h) : fail(404, 'No approval hierarchy')
    }
    if (rest[1] === 'levels') {
      const id = num(rest[0])
      return done('Levels', table('approval-levels').filter((l) => l.hierarchyId === id && l.isActive !== false).sort((a, b2) => Number(a.levelNo) - Number(b2.levelNo)))
    }
  }

  /* applicants */
  if (head === 'applicant-status-historys' && rest[0] === 'applicant') {
    const id = num(rest[1])
    return ok(table('applicant-status-historys').filter((h) => h.applicantId === id))
  }
  if (head === 'onboarding') {
    const res = onboarding(method, rest, b, user)
    if (res) return res
  }

  /* loans */
  if (head === 'loan-applications') {
    const res = loanApplications(method, rest, url.searchParams, b, user)
    if (res) return res
  }
  if (head === 'loan-origination') {
    const res = origination(method, rest, b, user)
    if (res) return res
  }

  /* everything else is plain CRUD on a table */
  if (head && rest.length <= 1) {
    const res = crud(method, head, rest[0], b, user)
    if (res) return res
  }

  return fail(404, `The demo backend has no ${method} ${url.pathname}`)
}

/** answers one request like the real API would, after a short pause so loading states still show */
export async function mockRequest(req: MockRequest): Promise<MockResponse> {
  await sleep(150 + Math.random() * 250)
  try {
    return route(req)
  } catch (err) {
    console.error('[demo backend]', req.method, req.url, err)
    return fail(500, 'The demo backend failed on this request')
  }
}
