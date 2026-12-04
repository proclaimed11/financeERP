/**
 * ==========================================================================================
 *  DEMO DATA: the starting sample data for the demo backend (./server.ts)
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link createSeed}: builds every sample table (roles, users, applicants, loans...)
 *   2. {@link buildCatalogue}: the sample permission list, from the Roles page's modules
 *   3. {@link DEMO_CODE}: the code the sample pages accept (applicant / guarantor OTP, reset)
 *
 * Nobody signs in with these sample users any more: sign-in is real (src/api/auth.ts).
 * Everything lives in memory, so a page refresh puts it back to exactly this.
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { MODULES } from '../pages/company/administration/roles/rolesData'

/** One sample row. */
export type Row = { id: number; [key: string]: unknown }
/** All sample tables by name. */
export type Tables = Record<string, Row[]>

/** Every emailed code on the sample pages (password reset, applicant OTP, guarantor OTP) is this. */
export const DEMO_CODE = '123456'

/* ---------- permissions catalogue, built from the Roles page's module list ---------- */

function buildCatalogue(): Row[] {
  const rows: Row[] = []
  for (const m of MODULES) {
    if (m.pages && m.pages.length > 0) {
      for (const p of m.pages)
        for (const action of p.actions)
          rows.push({ id: rows.length + 1, area: m.key, page: p.key, action, label: `${p.label}: ${action}`, kind: p.kind ?? null })
    } else {
      for (const action of m.actions)
        rows.push({ id: rows.length + 1, area: m.key, page: null, action, label: `${m.label}: ${action}`, kind: null })
    }
  }
  return rows
}

/* ---------- seed ---------- */

export function createSeed() {
  const permissions = buildCatalogue()
  const idsWhere = (test: (p: Row) => boolean) => permissions.filter(test).map((p) => p.id)

  // role id -> granted permission ids
  const rolePermissions: Record<number, number[]> = {
    1: permissions.map((p) => p.id), // Admin: everything
    2: idsWhere(
      (p) =>
        p.area === 'dashboard' ||
        p.area === 'applicants' ||
        (p.area === 'loans' && p.action !== 'approve' && p.action !== 'change-hierarchy') ||
        p.area === 'reports',
    ),
    3: idsWhere(
      (p) =>
        p.area === 'dashboard' ||
        (p.area === 'applicants' && p.action === 'view') ||
        (p.area === 'loans' && (p.action === 'view' || p.action === 'approve')) ||
        p.area === 'reports',
    ),
    4: idsWhere(
      (p) =>
        p.area === 'dashboard' ||
        p.area === 'collections' ||
        p.area === 'repayments' ||
        (p.area === 'applicants' && p.page === 'applicants' && p.action === 'view'),
    ),
  }

  const roles: Row[] = [
    { id: 1, name: 'Admin', description: 'Full access to the whole system', isActive: true, isSys: true, createdAt: '2026-01-05T08:00:00' },
    { id: 2, name: 'Loan Officer', description: 'Registers applicants and prepares loan applications', isActive: true, isSys: false, createdAt: '2026-01-05T08:00:00' },
    { id: 3, name: 'Approver', description: 'Credit committee, approves or rejects loan applications', isActive: true, isSys: false, createdAt: '2026-01-05T08:00:00' },
    { id: 4, name: 'Collector', description: 'Follows up repayments and collections', isActive: true, isSys: false, createdAt: '2026-02-01T08:00:00' },
  ]

  const user = (
    id: number, firstName: string, lastName: string, username: string, roleId: number | null,
    extra: { active?: boolean; twoFactor?: boolean; lastLogin?: string | null; created: string; phone: string },
  ): Row => ({
    id, username, firstName, middleName: '', lastName,
    email: `${username}@demofinance.co.tz`, phone: extra.phone, roleId,
    isActive: extra.active ?? true, isTwoFactorEnabled: extra.twoFactor ?? false,
    lastLoginAt: extra.lastLogin === null ? null : `${extra.lastLogin ?? '2026-11-28'}T09:15:00`,
    createdAt: `${extra.created}T08:00:00`,
  })

  const users: Row[] = [
    user(1, 'Admin', 'User', 'admin', 1, { phone: '0700000001', created: '2026-01-05' }),
    user(2, 'Asha', 'Mrema', 'asha', 2, { phone: '0713222111', created: '2026-01-12' }),
    user(3, 'Juma', 'Bakari', 'juma', 2, { phone: '0754333222', created: '2026-02-03', lastLogin: '2026-11-24' }),
    user(4, 'Credit', 'Committee', 'committee', 3, { phone: '0765444333', created: '2026-02-10', twoFactor: true }),
    user(5, 'Rehema', 'Salim', 'rehema', 4, { phone: '0688555666', created: '2026-04-18', lastLogin: '2026-11-22' }),
    user(6, 'Daudi', 'Mwanga', 'daudi', 4, { phone: '0654777888', created: '2026-03-01', active: false, lastLogin: '2026-08-15' }),
  ]

  /* ---------- applicants ---------- */

  const applicant = (
    id: number, firstName: string, lastName: string, gender: 'MALE' | 'FEMALE', dateOfBirth: string, phone: string,
    occupation: string, place: string, pin: string, status: string, created: string, isReturning = false,
  ): Row => ({
    id, applicantNo: `APP-17864367${String(67000 + id * 37).padStart(5, '0')}`,
    firstName, middleName: '', lastName, gender, dateOfBirth, phone,
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
    address: `${place} Street ${id * 7}`, occupation, locationName: place, locationPin: pin,
    nationality: 'Tanzanian', status, isReturning, createdAt: `${created}T10:30:00`,
  })

  const applicants: Row[] = [
    applicant(1, 'John', 'Doe', 'MALE', '1990-01-01', '0700000000', 'Software Engineer', 'Dar es Salaam', 'TZ-DSM-001', 'KYC_APPROVED', '2026-08-11'),
    applicant(2, 'Amina', 'Juma', 'FEMALE', '1988-05-14', '0712345678', 'Trader', 'Kariakoo', 'TZ-DSM-014', 'PENDING_KYC', '2026-09-02', true),
    applicant(3, 'Peter', 'Mwakyusa', 'MALE', '1985-11-23', '0755111222', 'Teacher', 'Mbeya', 'TZ-MBY-003', 'PENDING_OTP', '2026-09-14'),
    applicant(4, 'Grace', 'Mushi', 'FEMALE', '1992-03-09', '0766333444', 'Nurse', 'Arusha', 'TZ-ARS-021', 'REJECTED', '2026-09-20'),
    applicant(5, 'Hassan', 'Said', 'MALE', '1983-07-30', '0688555667', 'Driver', 'Dodoma', 'TZ-DOD-008', 'KYC_APPROVED', '2026-09-28', true),
    applicant(6, 'Neema', 'Kileo', 'FEMALE', '1995-12-02', '0654777889', 'Shop Owner', 'Moshi', 'TZ-MSH-005', 'PENDING_KYC', '2026-10-01'),
    applicant(7, 'Fatuma', 'Ally', 'FEMALE', '1987-04-17', '0715666777', 'Tailor', 'Tanga', 'TZ-TNG-011', 'KYC_APPROVED', '2026-10-06'),
    applicant(8, 'Baraka', 'Mollel', 'MALE', '1991-09-05', '0744888999', 'Farmer', 'Morogoro', 'TZ-MOR-002', 'KYC_APPROVED', '2026-10-12'),
  ]

  // how each applicant got to its status
  const statusPath: Record<string, string[]> = {
    PENDING_OTP: ['PENDING_OTP'],
    PENDING_KYC: ['PENDING_OTP', 'PENDING_KYC'],
    KYC_APPROVED: ['PENDING_OTP', 'PENDING_KYC', 'KYC_APPROVED'],
    REJECTED: ['PENDING_OTP', 'PENDING_KYC', 'REJECTED'],
  }
  const remarksFor: Record<string, string> = {
    PENDING_OTP: 'Registered',
    PENDING_KYC: 'Phone/email verified with OTP',
    KYC_APPROVED: 'KYC approved',
    REJECTED: 'KYC rejected: documents did not match',
  }

  const history: Row[] = []
  const identifications: Row[] = []
  const documents: Row[] = []
  const kyc: Row[] = []
  const profiles: Row[] = []
  const accounts: Row[] = []
  const debts: Row[] = []

  for (const a of applicants) {
    const created = String(a.createdAt)
    const day = created.slice(0, 10)
    const status = String(a.status)
    let previous: string | null = null
    statusPath[status].forEach((s, i) => {
      history.push({
        id: history.length + 1, applicantId: a.id, oldStatus: previous, newStatus: s, changedBy: s === 'PENDING_KYC' ? null : 2,
        remarks: remarksFor[s], changedAt: `${day}T${String(10 + i).padStart(2, '0')}:45:00`,
      })
      previous = s
    })

    const decided = status === 'KYC_APPROVED' || status === 'REJECTED'
    identifications.push({
      id: identifications.length + 1, applicantId: a.id, idType: 'NIDA', idNumber: `1990${String(a.id).padStart(4, '0')}1234500000${a.id}`,
      documentPath: '/uploads/sample-document.svg', verified: decided, verifiedAt: decided ? `${day}T12:00:00` : null, verifiedBy: decided ? 1 : null,
    })
    if (a.id % 2 === 1) {
      identifications.push({
        id: identifications.length + 1, applicantId: a.id, idType: 'TIN', idNumber: `1${a.id}2-345-67${a.id}`,
        documentPath: '/uploads/sample-document.svg', verified: decided, verifiedAt: decided ? `${day}T12:00:00` : null, verifiedBy: decided ? 1 : null,
      })
    }
    documents.push(
      { id: documents.length + 1, applicantId: a.id, documentType: 'NIDA', fileName: `nida-${a.id}.svg`, filePath: '/uploads/sample-document.svg', mimeType: 'image/svg+xml', uploadedAt: `${day}T10:35:00`, uploadedBy: null, verified: decided },
      { id: documents.length + 2, applicantId: a.id, documentType: 'ID_SCAN', fileName: `id-scan-${a.id}.svg`, filePath: '/uploads/sample-document.svg', mimeType: 'image/svg+xml', uploadedAt: `${day}T10:36:00`, uploadedBy: null, verified: decided },
    )
    if (decided) {
      kyc.push({
        id: kyc.length + 1, applicantId: a.id, status: status === 'KYC_APPROVED' ? 'APPROVED' : 'REJECTED', verificationType: 'FULL_KYC',
        remarks: remarksFor[status], verifiedBy: 1, verifiedAt: `${day}T12:00:00`, createdAt: `${day}T12:00:00`,
        expiresAt: status === 'KYC_APPROVED' ? `${Number(day.slice(0, 4)) + 1}${day.slice(4)}T12:00:00` : null,
      })
    }
    if (status === 'KYC_APPROVED') {
      const income = 1_200_000 + a.id * 150_000
      profiles.push({
        id: profiles.length + 1, applicantId: a.id, assessedAt: `${day}T13:00:00`, incomeSource: a.id % 2 ? 'Employed' : 'Self-employed',
        remarks: a.id % 2 ? 'Demo Tech Ltd' : 'Own business', monthlyIncome: income, monthlyExpenses: Math.round(income * 0.45), monthlyCashFlow: Math.round(income * 0.55),
      })
      accounts.push({
        id: accounts.length + 1, applicantId: a.id, accountType: 'MOBILE_MONEY', bankName: 'M-Pesa', accountNumber: a.phone,
        mobileNumber: a.phone, status: 'PRIMARY', createdAt: `${day}T13:05:00`,
      })
      if (a.id === 1) {
        accounts.push({ id: accounts.length + 1, applicantId: 1, accountType: 'BANK_TRANSFER', bankName: 'CRDB Bank', accountNumber: '0152234567800', mobileNumber: null, status: 'ACTIVE', createdAt: `${day}T13:06:00` })
        debts.push({ id: 1, applicantId: 1, creditor: 'NMB Bank', outstandingAmount: 850_000, monthlyPayment: 120_000, dueDate: '2027-04-30', status: 'ACTIVE', createdAt: `${day}T13:10:00` })
      }
    }
  }

  /* ---------- approval hierarchy ---------- */

  const hierarchies: Row[] = [
    { id: 1, name: 'Standard Loans', isDefault: true, isActive: true, createdAt: '2026-01-05T08:00:00' },
    { id: 2, name: 'Large Loans', isDefault: false, isActive: true, createdAt: '2026-03-15T08:00:00' },
  ]
  const levels: Row[] = [
    { id: 1, hierarchyId: 1, levelNo: 1, levelName: 'Loan officer review', requiredRole: 'Loan Officer', isActive: true },
    { id: 2, hierarchyId: 1, levelNo: 2, levelName: 'Credit committee', requiredRole: 'Approver', isActive: true },
    { id: 3, hierarchyId: 2, levelNo: 1, levelName: 'Loan officer review', requiredRole: 'Loan Officer', isActive: true },
    { id: 4, hierarchyId: 2, levelNo: 2, levelName: 'Credit committee', requiredRole: 'Approver', isActive: true },
    { id: 5, hierarchyId: 2, levelNo: 3, levelName: 'Final sign-off', requiredRole: 'Admin', isActive: true },
  ]

  /* ---------- loan applications, approvals and loans ---------- */

  const application = (id: number, applicantId: number, amount: number, status: string, stage: string, created: string, extra: Partial<Row> = {}): Row => ({
    id, applicationNo: `LA-2026-${String(id).padStart(4, '0')}`, applicantId, loanOfficerId: 2,
    requestedAmount: amount, interestMethod: 'REDUCING', interestRate: 18, tenure: 12, penaltyRate: 2,
    guarantorRequired: true, collateralRequired: false, creditAssessmentRequired: true,
    status, currentStage: stage, finalized: status !== 'DRAFT', approvePolicyId: null,
    createdAt: `${created}T09:00:00`, updatedAt: `${created}T11:00:00`, submittedAt: status === 'DRAFT' ? null : `${created}T11:00:00`,
    ...extra,
  })

  const loanApplications: Row[] = [
    application(1, 5, 3_000_000, 'APPROVED', 'SUBMITTED', '2026-10-02'),
    application(2, 1, 2_500_000, 'PENDING_APPROVAL', 'SUBMITTED', '2026-11-10'),
    application(3, 7, 1_500_000, 'CREDIT_APPROVED', 'SUBMITTED', '2026-11-20'),
    application(4, 8, 6_000_000, 'REJECTED', 'SUBMITTED', '2026-11-05', { collateralRequired: true }),
    application(5, 8, 1_000_000, 'DRAFT', 'LOAN_DETAILS', '2026-11-27', { requestedAmount: 1_000_000, tenure: 6 }),
  ]

  const guarantors: Row[] = [
    { id: 1, applicationId: 1, fullName: 'Mariam Said', phone: '0713000111', idNumber: '19850101123450000011', address: 'Dodoma Area C', email: 'mariam.said@example.com', locationName: 'Dodoma', locationPin: 'TZ-DOD-010', status: 'VERIFIED', isActive: true },
    { id: 2, applicationId: 2, fullName: 'Paul Doe', phone: '0713000222', idNumber: '19870202123450000022', address: 'Mikocheni B', email: 'paul.doe@example.com', locationName: 'Dar es Salaam', locationPin: 'TZ-DSM-033', status: 'VERIFIED', isActive: true },
    { id: 3, applicationId: 3, fullName: 'Zainabu Ally', phone: '0713000333', idNumber: '19890303123450000033', address: 'Tanga Central', email: 'zainabu.ally@example.com', locationName: 'Tanga', locationPin: 'TZ-TNG-004', status: 'VERIFIED', isActive: true },
    { id: 4, applicationId: 4, fullName: 'Elia Mollel', phone: '0713000444', idNumber: '19800404123450000044', address: 'Morogoro Mjini', email: 'elia.mollel@example.com', locationName: 'Morogoro', locationPin: 'TZ-MOR-007', status: 'VERIFIED', isActive: true },
  ]
  const collaterals: Row[] = [
    { id: 1, applicationId: 4, collateralType: 'VEHICLE', description: 'Toyota IST 2012, T 123 ABC', estimatedValue: 9_000_000, status: 'VERIFIED' },
  ]
  const collateralVerifications: Row[] = [
    { id: 1, collateralId: 1, ownershipVerified: true, existingPledgeVerified: true, verifiedBy: 2, remarks: 'Card and logbook checked', verifiedAt: '2026-11-05T10:00:00' },
  ]
  const collateralDocuments: Row[] = [
    { id: 1, collateralId: 1, documentType: 'LOGBOOK', documentNumber: 'LB-445566', filePath: '/uploads/sample-document.svg', verified: true },
  ]

  const creditAssessments: Row[] = [
    { id: 1, applicationId: 1, income: 1_950_000, expenses: 877_500, cashFlow: 1_072_500, totalExistingDebt: 0, hasPendingPayments: false, decision: 'APPROVE', assessmentNotes: 'Stable income, good history', assessedBy: 2, assessedAt: '2026-10-02T12:00:00' },
    { id: 2, applicationId: 2, income: 1_350_000, expenses: 607_500, cashFlow: 742_500, totalExistingDebt: 850_000, hasPendingPayments: false, decision: 'APPROVE', assessmentNotes: 'Existing NMB loan is serviced on time', assessedBy: 2, assessedAt: '2026-11-10T12:00:00' },
    { id: 3, applicationId: 3, income: 2_250_000, expenses: 1_012_500, cashFlow: 1_237_500, totalExistingDebt: 0, hasPendingPayments: false, decision: 'APPROVE', assessmentNotes: '', assessedBy: 3, assessedAt: '2026-11-20T12:00:00' },
    { id: 4, applicationId: 4, income: 2_400_000, expenses: 2_300_000, cashFlow: 100_000, totalExistingDebt: 0, hasPendingPayments: true, decision: 'REJECT', assessmentNotes: 'Cash flow too low for the amount requested', assessedBy: 3, assessedAt: '2026-11-05T12:00:00' },
  ]

  const approvals: Row[] = [
    { id: 1, applicationId: 1, approvalLevelId: 1, decision: 'APPROVED', approverId: 2, comments: 'Documents complete', decidedAt: '2026-10-03T09:00:00' },
    { id: 2, applicationId: 1, approvalLevelId: 2, decision: 'APPROVED', approverId: 4, comments: 'Approved by committee', decidedAt: '2026-10-04T15:00:00' },
    { id: 3, applicationId: 2, approvalLevelId: 1, decision: 'APPROVED', approverId: 3, comments: 'Recommended', decidedAt: '2026-11-12T10:00:00' },
  ]

  const appHistory: Row[] = []
  const pushHistory = (applicationId: number, path: [string | null, string, string][]) =>
    path.forEach(([from, to, at]) =>
      appHistory.push({ id: appHistory.length + 1, applicationId, oldStatus: from, newStatus: to, changedBy: 2, remarks: '', changedAt: at }),
    )
  pushHistory(1, [[null, 'DRAFT', '2026-10-02T09:00:00'], ['DRAFT', 'SUBMITTED', '2026-10-02T11:00:00'], ['SUBMITTED', 'CREDIT_APPROVED', '2026-10-02T12:00:00'], ['CREDIT_APPROVED', 'PENDING_APPROVAL', '2026-10-03T09:00:00'], ['PENDING_APPROVAL', 'APPROVED', '2026-10-04T15:00:00']])
  pushHistory(2, [[null, 'DRAFT', '2026-11-10T09:00:00'], ['DRAFT', 'SUBMITTED', '2026-11-10T11:00:00'], ['SUBMITTED', 'CREDIT_APPROVED', '2026-11-10T12:00:00'], ['CREDIT_APPROVED', 'PENDING_APPROVAL', '2026-11-12T10:00:00']])
  pushHistory(3, [[null, 'DRAFT', '2026-11-20T09:00:00'], ['DRAFT', 'SUBMITTED', '2026-11-20T11:00:00'], ['SUBMITTED', 'CREDIT_APPROVED', '2026-11-20T12:00:00']])
  pushHistory(4, [[null, 'DRAFT', '2026-11-05T09:00:00'], ['DRAFT', 'SUBMITTED', '2026-11-05T11:00:00'], ['SUBMITTED', 'REJECTED', '2026-11-05T12:00:00']])
  pushHistory(5, [[null, 'DRAFT', '2026-11-27T09:00:00']])

  const loans: Row[] = [
    { id: 1, loanNo: 'LN-2026-0001', applicantId: 5, applicationId: 1, status: 'ACTIVE', principalAmount: 3_000_000, outstandingPrincipal: 2_250_000, outstandingInterest: 180_000, outstandingPenalty: 0, overdueDays: 0, disbursementDate: '2026-10-06', createdAt: '2026-10-06T09:00:00' },
    { id: 2, loanNo: 'LN-2025-0187', applicantId: 1, applicationId: null, status: 'CLOSED', principalAmount: 1_200_000, outstandingPrincipal: 0, outstandingInterest: 0, outstandingPenalty: 0, overdueDays: 0, disbursementDate: '2025-09-15', createdAt: '2025-09-15T09:00:00' },
  ]

  const auditLogs: Row[] = [
    { id: 1, userId: 1, action: 'LOGIN', entityType: 'SESSION', entityId: null, oldValues: null, newValues: null, ipAddress: '192.168.1.10', createdAt: '2026-11-28T08:02:11' },
    { id: 2, userId: 2, action: 'CREATE', entityType: 'APPLICANT', entityId: 8, oldValues: null, newValues: JSON.stringify({ firstName: 'Baraka', lastName: 'Mollel' }), ipAddress: '192.168.1.22', createdAt: '2026-10-12T10:30:00' },
    { id: 3, userId: 1, action: 'UPDATE', entityType: 'APPLICANT', entityId: 8, oldValues: JSON.stringify({ status: 'PENDING_KYC' }), newValues: JSON.stringify({ status: 'KYC_APPROVED' }), ipAddress: '192.168.1.10', createdAt: '2026-10-12T12:00:00' },
    { id: 4, userId: 2, action: 'CREATE', entityType: 'LOAN_APPLICATION', entityId: 2, oldValues: null, newValues: JSON.stringify({ requestedAmount: 2_500_000 }), ipAddress: '192.168.1.22', createdAt: '2026-11-10T09:00:00' },
    { id: 5, userId: 3, action: 'APPROVE', entityType: 'LOAN_APPLICATION', entityId: 2, oldValues: JSON.stringify({ status: 'CREDIT_APPROVED' }), newValues: JSON.stringify({ status: 'PENDING_APPROVAL' }), ipAddress: '192.168.1.31', createdAt: '2026-11-12T10:00:00' },
    { id: 6, userId: 1, action: 'UPDATE', entityType: 'USER', entityId: 6, oldValues: JSON.stringify({ isActive: true }), newValues: JSON.stringify({ isActive: false }), ipAddress: '192.168.1.10', createdAt: '2026-11-15T16:20:00' },
    { id: 7, userId: 1, action: 'CREATE', entityType: 'LOAN', entityId: 1, oldValues: null, newValues: JSON.stringify({ loanNo: 'LN-2026-0001', principalAmount: 3_000_000 }), ipAddress: '192.168.1.10', createdAt: '2026-10-06T09:00:00' },
  ]

  const tables: Tables = {
    users,
    roles,
    permissions,
    'approval-hierarchys': hierarchies,
    'approval-levels': levels,
    approvals,
    applicants,
    'applicant-identifications': identifications,
    'applicant-documents': documents,
    'applicant-status-historys': history,
    'kyc-verifications': kyc,
    'financial-profiles': profiles,
    'existing-debts': debts,
    'member-accounts': accounts,
    'loan-applications': loanApplications,
    'application-status-historys': appHistory,
    'credit-assessments': creditAssessments,
    guarantors,
    'guarantor-verifications': [],
    collaterals,
    'collateral-verifications': collateralVerifications,
    'collateral-documents': collateralDocuments,
    loans,
    'audit-logs': auditLogs,
  }

  return {
    tables,
    rolePermissions,
    settings: { minPasswordLength: 8, idleTimeoutMinutes: 30, absoluteTimeoutHours: 12, otpExpiryMinutes: 5 },
  }
}
