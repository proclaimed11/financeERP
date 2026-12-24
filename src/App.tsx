/**
 * ==========================================================================================
 *  APP: every page address (route) and who may open it
 * ==========================================================================================
 *
 * How a visit is handled, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link App}: matches the address to a page
 *   2. {@link LoginRoute}: signs in; when a code was emailed it opens {@link TwoFactorRoute}
 *   3. {@link ProtectedRoute}: signed-out visitors go to the landing page or /login
 *   4. {@link useHomePath}: each person's own home: platform admin -> /platform, whoever may see Company Dashboard
 *      -> /company-overview, else Branch Dashboard -> /branch-overview, else Accounting Dashboard (/accounting-overview)
 *   5. {@link HomeRoute} (the address "/") and {@link AfterSignIn} (right after sign-in) both send the user there,
 *      so sign-in, a refresh, a typed address and every "Home" link land on the same page
 *   6. RequirePermission: each page group checks the role may open it
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth/authContext'
import { RequirePermission } from './pages/auth/requirePermission'
import { BranchSwitchWatcher } from './components/layout/switchBranchDialog'
import { useRoles } from './pages/company/administration/roles/rolesContext'
import { useMyCompany } from './api/companies'
import { Login } from './pages/auth/login'
import { TwoFactor } from './pages/auth/twoFactor'
import { ForgotPassword } from './pages/auth/forgotPassword'
import { ResetPassword } from './pages/auth/resetPassword'
import { Register } from './pages/auth/register'
import { AccountLocked } from './pages/auth/accountLocked'
import { AcceptInvitation } from './pages/auth/acceptInvitation'
import { Landing } from './pages/landing'
import { PlatformOverviewPage } from './pages/platform/platformOverview'
import { PlatformCompaniesPage } from './pages/platform/platformCompanies'
import { PlatformCompanyDetailPage } from './pages/platform/platformCompanyDetail'
import { PlatformAdminsPage } from './pages/platform/platformAdmins'
import { PlatformChangeRequestsPage } from './pages/platform/platformChangeRequests'
import { PlatformSubscriptionsPage } from './pages/platform/platformSubscriptions'
import { PlatformPlansPage } from './pages/platform/platformPlans'
import { MyAccountPage } from './pages/auth/myAccount'
import { NotFound } from './pages/errors/notFound'
import { NoAccess } from './pages/errors/noAccess'
import { SessionExpired } from './pages/errors/sessionExpired'
import { Dashboard } from './pages/company/dashboard'
import { Applicants } from './pages/company/applicants/allApplicants'
import { NewApplicantPage } from './pages/company/applicants/newApplicant'
import { ApplicantProfile } from './pages/company/applicants/applicantProfile'
import { KycReview } from './pages/company/applicants/applicantsKYCReview'
import { Preloader } from './components/preloader'
import { LoanApplications } from './pages/company/loans/loanApplications'
import { LoanApplicationProfile } from './pages/company/loans/loanApplicationProfile'
import { NewLoanApplicationPage } from './pages/company/loans/newLoanApplication'
import { ApprovalsPage } from './pages/company/loans/approvals'
import { ContractsPage } from './pages/company/loans/contracts'
import { DisbursementsPage } from './pages/company/loans/disbursements'
import { LoansPage } from './pages/company/loans/loans'
import { LoanProfile } from './pages/company/loans/loanProfile'
import { ThemeSettingsPage } from './pages/company/administration/themeSettings'
import { PaymentsPage } from './pages/company/loans/payments'
import { PenaltiesPage } from './pages/company/loans/penalties'
import { CollectionCasesPage } from './pages/company/collections/collectionCases'
import { RecoveryCasesPage } from './pages/company/collections/recoveryCases'
import { NplPage } from './pages/company/collections/npl'
import { ChartOfAccountsPage } from './pages/company/accounting/chartOfAccounts'
import { GlTransactionsPage } from './pages/company/accounting/glTransactions'
import { ReportsPage } from './pages/company/reports/reports'
import { ComingSoonPage } from './pages/company/comingSoon'
import { EventsPage } from './pages/company/events'
import { UsersPage } from './pages/company/administration/users/users'
import { RolesPage } from './pages/company/administration/roles/roles'
import { ApprovalHierarchyPage } from './pages/company/administration/approvalHierarchy/approvalHierarchy'
import { CompanyProfilePage } from './pages/company/administration/companyProfile/companyProfile'
import { BranchesPage } from './pages/company/administration/branches/branches'
import { BranchProfilePage } from './pages/company/administration/branches/branchProfile'
import { CompanyOverviewPage } from './pages/company/administration/branches/companyOverview'
import { MyBranchOverviewPage } from './pages/company/administration/branches/myBranchOverview'
import { RequestsPage } from './pages/company/administration/requests/requests'
import { SecurityPage } from './pages/company/administration/security/security'
import { NotificationsPage } from './pages/company/administration/notifications/notifications'
import { AuditPage } from './pages/company/administration/audit/audit'
import { SecuritiesPage } from './pages/company/loans/securities'
import { SessionWatcher } from './auth/sessionWatcher'
import { ErrorBoundary } from './components/errorBoundary'

// pages inside this route need a logged-in user
function ProtectedRoute() {
  const { isAuthenticated } = useAuth()
  const { pathname } = useLocation()
  if (isAuthenticated) return <Outlet />
  // a signed-out visitor at the main address sees the landing page; any other page still asks them to sign in
  return pathname === '/' ? <Landing /> : <Navigate to="/login" replace />
}

/** Accounting Dashboard's own address ("/" now means "my home"). */
export const ACCOUNTING_OVERVIEW_PATH = '/accounting-overview'

/** The signed-in user's home page, or null while the account type is still loading. */
function useHomePath(): string | null {
  const { user } = useAuth()
  const { can } = useRoles()
  const companyUser = !!user && !user.isPlatformAdmin
  // only a Company has overviews; the type comes with the user (GET /users/me), the company is read only if missing
  const { data: company, isLoading } = useMyCompany(companyUser && !user?.businessType)
  if (!user) return null
  if (user.isPlatformAdmin) return '/platform'
  const businessType = user.businessType ?? company?.businessType
  if (!businessType && isLoading) return null
  // an Individual account has no overviews (checked here too, in case can() has not read the type yet)
  if (businessType === 'INDIVIDUAL') return ACCOUNTING_OVERVIEW_PATH
  if (can('administration', 'view', 'company-overview')) return '/company-overview'
  if (can('administration', 'view', 'branch-overview')) return '/branch-overview'
  return ACCOUNTING_OVERVIEW_PATH
}

/** Right after sign-in: opens the user's home page. */
function AfterSignIn() {
  const home = useHomePath()
  return home ? <Navigate to={home} replace /> : null
}

function LoginRoute() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  // already logged in -> skip the login page
  if (isAuthenticated) return <AfterSignIn />

  return (
    <Login
      onLogin={async (email, password) => {
        const result = await login(email, password)
        // 2FA is on: the code was emailed, go and ask for it
        if (result.status === 'two-factor') {
          navigate('/two-factor', { state: { email: result.email, message: result.message } })
        }
        // otherwise the session is set and the check above redirects to the dashboard
      }}
    />
  )
}

function TwoFactorRoute() {
  const { isAuthenticated } = useAuth()
  const state = useLocation().state as { email?: string } | null
  if (isAuthenticated) return <AfterSignIn />
  // opened directly, without having signed in first
  if (!state?.email) return <Navigate to="/login" replace />
  return <TwoFactor />
}

function ForgotPasswordRoute() {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/" replace />
  return <ForgotPassword />
}

function ResetPasswordRoute() {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/" replace />
  return <ResetPassword />
}

/** The address "/": opens the user's home page, whichever way they arrived. */
function HomeRoute() {
  const home = useHomePath()
  return home ? <Navigate to={home} replace /> : null
}

// public pages for signed-out visitors only: a signed-in user goes to the dashboard instead
function SignedOutOnly({ children }: { children: React.ReactElement }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? <Navigate to="/" replace /> : children
}

function App() {
  const { isAuthenticated } = useAuth()
  const { pathname } = useLocation()
  return (
    <>
    <Preloader />
      {isAuthenticated && <SessionWatcher />}
      {/* the branch-switch loader with its steps; ends the switch once the new page is shown */}
      <BranchSwitchWatcher />
      <ErrorBoundary resetKey={pathname}>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/two-factor" element={<TwoFactorRoute />} />
        <Route path="/forgot-password" element={<ForgotPasswordRoute />} />
        <Route path="/reset-password" element={<ResetPasswordRoute />} />
        <Route path="/register" element={<SignedOutOnly><Register /></SignedOutOnly>} />
        <Route path="/account-locked" element={<SignedOutOnly><AccountLocked /></SignedOutOnly>} />
        <Route path="/accept-invitation" element={<SignedOutOnly><AcceptInvitation /></SignedOutOnly>} />
        <Route path="/session-expired" element={<SessionExpired />} />

          <Route element={<ProtectedRoute />}>
          {/* open to every signed-in user, whatever the role (the 403 page must stay here or it would redirect forever) */}
          <Route path="/" element={<HomeRoute />} />
          <Route path={ACCOUNTING_OVERVIEW_PATH} element={<Dashboard />} />
          <Route path="/account" element={<MyAccountPage />} />
          <Route path="/no-access" element={<NoAccess />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          {/* events: open to every role for now, like notifications */}
          <Route path="/events" element={<EventsPage />} />

          {/* applicants */}
          <Route element={<RequirePermission area="applicants" page="applicants" />}>
            <Route path="/applicants" element={<Applicants />} />
            <Route path="/applicants/:id" element={<ApplicantProfile />} />
            <Route element={<RequirePermission area="applicants" page="applicants" action="create" />}>
              <Route path="/applicants/new" element={<NewApplicantPage />} />
            </Route>
          </Route>
          <Route element={<RequirePermission area="applicants" page="kyc-review" />}>
            <Route path="/kyc-review" element={<KycReview />} />
          </Route>

          {/* loans */}
          <Route element={<RequirePermission area="loans" page="applications" />}>
            <Route path="/loan-applications" element={<LoanApplications />} />
            <Route path="/loan-applications/:id" element={<LoanApplicationProfile />} />
            <Route element={<RequirePermission area="loans" page="applications" action="create" />}>
              <Route path="/loan-applications/new" element={<NewLoanApplicationPage />} />
            </Route>
          </Route>
          <Route element={<RequirePermission area="loans" page="approvals" />}>
            <Route path="/loan-approvals" element={<ApprovalsPage />} />
          </Route>
          <Route element={<RequirePermission area="loans" page="contracts" />}>
            <Route path="/loan-contracts" element={<ContractsPage />} />
          </Route>
          <Route element={<RequirePermission area="loans" page="securities" />}>
            <Route path="/collateral-guarantors" element={<SecuritiesPage />} />
          </Route>
          <Route element={<RequirePermission area="loans" page="disbursements" />}>
            <Route path="/loan-disbursements" element={<DisbursementsPage />} />
          </Route>
          <Route element={<RequirePermission area="loans" page="loans" />}>
            <Route path="/loans" element={<LoansPage />} />
            <Route path="/loans/:id" element={<LoanProfile />} />
          </Route>

          {/* repayments */}
          <Route element={<RequirePermission area="repayments" page="payments" />}>
            <Route path="/payments" element={<PaymentsPage />} />
          </Route>
          <Route element={<RequirePermission area="repayments" page="penalties" />}>
            <Route path="/penalties" element={<PenaltiesPage />} />
          </Route>

          {/* collections */}
          <Route element={<RequirePermission area="collections" page="collection-cases" />}>
            <Route path="/collection-cases" element={<CollectionCasesPage />} />
          </Route>
          <Route element={<RequirePermission area="collections" page="recovery-cases" />}>
            <Route path="/recovery-cases" element={<RecoveryCasesPage />} />
          </Route>
          <Route element={<RequirePermission area="collections" page="npl" />}>
            <Route path="/npl" element={<NplPage />} />
          </Route>

          {/* accounting */}
          <Route element={<RequirePermission area="accounting" page="chart-of-accounts" />}>
            <Route path="/chart-of-accounts" element={<ChartOfAccountsPage />} />
          </Route>
          <Route element={<RequirePermission area="accounting" page="gl-transactions" />}>
            <Route path="/gl-transactions" element={<GlTransactionsPage />} />
          </Route>

          {/* finance modules still being built: each shows the shared "coming soon" page */}
          <Route element={<RequirePermission area="accounting" page="journal-entries" />}>
            <Route path="/journal-entries" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="accounting" page="trial-balance" />}>
            <Route path="/trial-balance" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="receivables" page="customers" />}>
            <Route path="/customers" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="receivables" page="invoices" />}>
            <Route path="/invoices" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="receivables" page="receipts" />}>
            <Route path="/receipts" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="payables" page="suppliers" />}>
            <Route path="/suppliers" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="payables" page="bills" />}>
            <Route path="/bills" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="payables" page="supplier-payments" />}>
            <Route path="/supplier-payments" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="cash-bank" page="bank-accounts" />}>
            <Route path="/bank-accounts" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="cash-bank" page="reconciliation" />}>
            <Route path="/reconciliation" element={<ComingSoonPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="subscription" />}>
            <Route path="/subscription" element={<ComingSoonPage />} />
          </Route>

          {/* reports: one page, so the guard asks about the area */}
          <Route element={<RequirePermission area="reports" />}>
            <Route path="/reports" element={<ReportsPage />} />
          </Route>

          {/* administration */}
          <Route element={<RequirePermission area="administration" page="users" />}>
            <Route path="/users" element={<UsersPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="roles" />}>
            <Route path="/roles" element={<RolesPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="approval-hierarchy" />}>
            <Route path="/approval-hierarchy" element={<ApprovalHierarchyPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="company-profile" />}>
            <Route path="/company-profile" element={<CompanyProfilePage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="branches" />}>
            <Route path="/branches" element={<BranchesPage />} />
            <Route path="/branches/:branchId" element={<BranchProfilePage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="company-overview" />}>
            <Route path="/company-overview" element={<CompanyOverviewPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="branch-overview" />}>
            <Route path="/branch-overview" element={<MyBranchOverviewPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="requests" />}>
            <Route path="/requests" element={<RequestsPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="security" />}>
            <Route path="/security" element={<SecurityPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="audit" />}>
            <Route path="/audit" element={<AuditPage />} />
          </Route>
          <Route element={<RequirePermission area="administration" page="theme-settings" />}>
            <Route path="/theme-settings" element={<ThemeSettingsPage />} />
          </Route>

          {/* platform (master dashboard): platform admins only, see rolesProvider.tsx */}
          <Route element={<RequirePermission area="platform" />}>
            <Route path="/platform" element={<PlatformOverviewPage />} />
            <Route path="/platform/companies" element={<PlatformCompaniesPage />} />
            <Route path="/platform/companies/:id" element={<PlatformCompanyDetailPage />} />
            <Route path="/platform/admins" element={<PlatformAdminsPage />} />
            <Route path="/platform/change-requests" element={<PlatformChangeRequestsPage />} />
            <Route path="/platform/subscriptions" element={<PlatformSubscriptionsPage />} />
            <Route path="/platform/plans" element={<PlatformPlansPage />} />
          </Route>

          {/* new pages go here: add the page to rolesData.ts, then wrap its route in its own guard */}
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
      </ErrorBoundary>
    </>
  )
}

export default App