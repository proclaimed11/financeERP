/**
 * ==========================================================================================
 *  COMPANY PROFILE: the company's own details, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link CompanyProfilePage}: loads the signed-in user's company ({@link useMyCompany}); a branch user only views it
 *      ("managed by Head Branch"), and branches' new-role requests are left to the Roles page
 *   2. {@link DetailsForm}: name, phone, country, region, district and currency; checked, then SENT FOR APPROVAL:
 *      the change applies only after the platform admin approves it; {@link RequestNotice} says what is waiting
 *      (or why the last change was rejected), and no new change can be sent while one is waiting
 *      (the company email and business type have their own dialogs)
 *      ({@link useCompanyProfileMutations}.update); only roles with Company Profile -> Edit can change them
 *   3. {@link EmailChangeDialog}: "Change email" emails a 6-digit code to the NEW address; typing it back changes the
 *      email at once ({@link useCompanyProfileMutations}.requestEmail / .verifyEmail)
 *   4. {@link BusinessTypeDialog}: "Change business type" asks to switch Company <-> Individual (a Company needs a
 *      certificate); it also waits for the platform admin ({@link useCompanyProfileMutations}.changeType)
 *   5. {@link RegistrationCard}: what was fixed at registration (email, TIN, type, status), read-only
 *   6. {@link PlanCard}: the subscription plan, with "Upgrade plan" (needs Subscription -> View / Edit)
 *   7. {@link UploadRow}: shows the logo (as a picture) and the certificate ("View" opens it), downloaded with
 *      {@link useCompanyFile} and {@link useFileUrl}; uploads a new logo (PNG/JPG/WebP) or certificate (PDF/PNG/JPG),
 *      2 MB each; a new certificate waits for the platform admin's approval
 *   8. {@link DeactivateAccountCard}: "Deactivate company account" with a typed confirmation sends a deactivation
 *      request ({@link useCompanyProfileMutations}.requestDeactivate). For a Company the Manager, then the Admin approve it in
 *      {@link RequestNotice} ({@link InternalReviewDialog}); then the platform admin. On approval the account is
 *      switched off and everyone is signed out; it is never deleted, the platform admin can switch it back on
 *   9. After a save or an upload a toast pops up at the top right ({@link notifySuccess} / {@link notifyError})
 *  10. {@link RequestNotice} also has "Show approval history" ({@link ApprovalHistory}): each step and its comment
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Badge, Button, Modal, Select, SimpleGrid, Skeleton, Text, TextInput, Textarea } from '@mantine/core'
import { useAuth } from '../../../../auth/authContext'
import { notifyError, notifySuccess } from '../../../../utils/notify'
import dayjs from 'dayjs'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import {
  useCompanyFile,
  useCompanyProfileMutations,
  useMyChangeRequests,
  useMyCompany,
  type BusinessType,
  type CompanyProfile,
  type UpdateCompanyBody,
} from '../../../../api/companies'
import { DEFAULT_CHAIN, isDeactivation, isMyStep, stageRole, type ChangeRequest } from '../../../../api/platform'
import { ApprovalHistory } from '../../../platform/platformChangeRequests'
import { CURRENCIES, UPLOADS, fileProblem, isPhone } from './companyProfileData'
import { usePageAccess } from '../../../auth/usePageAccess'
import { PlanCard } from './planCard'

// #region Pieces

/** The white card look. */
const CARD = 'rounded-md bg-white shadow-card'

/** The form's values (the same fields the backend accepts). */
type Values = UpdateCompanyBody
/** One message per field. */
type Errors = Partial<Record<keyof Values, string>>

/** The form's starting values, from the saved company. */
const toValues = (c: CompanyProfile): Values => ({
  companyBusinessName: c.companyBusinessName ?? '',
  companyPhoneNumber: c.companyPhoneNumber ?? '',
  country: c.country ?? '',
  region: c.region ?? '',
  district: c.district ?? '',
  companyCurrency: c.companyCurrency ?? 'TZS',
})

/** Trims every value before it is sent. */
const trimmed = (v: Values): Values => ({
  companyBusinessName: v.companyBusinessName.trim(),
  companyPhoneNumber: v.companyPhoneNumber.trim(),
  country: v.country.trim(),
  region: v.region.trim(),
  district: v.district.trim(),
  companyCurrency: v.companyCurrency,
})

/** The checks done before saving. */
function check(v: Values): Errors {
  const e: Errors = {}
  if (!v.companyBusinessName.trim()) e.companyBusinessName = 'Enter the business name'
  if (v.companyPhoneNumber.trim() && !isPhone(v.companyPhoneNumber)) e.companyPhoneNumber = 'Use e.g. +255700000000'
  if (!v.country.trim()) e.country = 'Enter the country'
  if (!v.companyCurrency) e.companyCurrency = 'Choose the currency'
  return e
}

/** A card's title. */
function SectionTitle({ children }: { children: string }) {
  return (
    <Text size="sm" fw={600} mb={6}>
      {children}
    </Text>
  )
}

/** "PENDING_REVIEW" -> "Pending review" */
const words = (value?: string | null) =>
  value ? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ') : 'Not set'

/** The badge colour of a status. */
const statusColor = (value?: string | null) =>
  value === 'APPROVED' || value === 'ACTIVE' ? 'green' : value === 'REJECTED' || value === 'SUSPENDED' ? 'red' : 'yellow'

// #endregion

// #region Page

/** The Company Profile page. */
export function CompanyProfilePage() {
  const { data: company, isLoading, error } = useMyCompany()
  const { canEdit, canDelete } = usePageAccess('administration', 'company-profile')
  const { user } = useAuth()
  // the newest request decides the notice: one waiting, or the last one rejected (with the reason).
  // A branch's new-role request is decided on the Roles page, so it never shows or blocks anything here
  const { data: all } = useMyChangeRequests(!!company)
  const requests = all?.filter((r) => r.changeType !== 'ROLE_UPDATE')
  const pending = requests?.find((r) => r.status === 'PENDING') ?? null
  const latest = requests?.[0] ?? null

  return (
    <DashboardLayout
      title="Company Profile"
      subtitle="Your company's details, as registered and shown across the system"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Administration' }, { label: 'Company Profile' }]}
    >
      <div className="space-y-4">
        {isLoading ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <Skeleton h={420} radius="md" />
            <Skeleton h={420} radius="md" />
          </div>
        ) : error || !company ? (
          <Alert color="red" variant="light" icon={<AppIcon name="circle-x" />}>
            <Text size="sm">
              {error instanceof Error ? error.message : 'The company profile could not be loaded.'} Refresh the page to
              try again.
            </Text>
          </Alert>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-4">
              {!canEdit && (
                <Alert color="gray" variant="light" icon={<AppIcon name="lock-keyhole" />}>
                  <Text size="sm">
                    {user?.branchId
                      ? 'These details are managed by Head Branch. You can view them but not change them.'
                      : 'Your role can view these details but not change them.'}
                  </Text>
                </Alert>
              )}
              <RequestNotice pending={pending} latest={latest} canEdit={canEdit} chain={company?.approvalHierarchy} />
              {/* rebuilt when another company is loaded, so the form always starts from the saved details */}
              <DetailsForm key={company.id} company={company} canEdit={canEdit} waiting={!!pending} />
              {canDelete && <DeactivateAccountCard company={company} waiting={!!pending} />}
            </div>
            <div className="space-y-4">
              <PlanCard />
              <RegistrationCard company={company} />
              <div className={`${CARD} p-5`}>
                <SectionTitle>Documents</SectionTitle>
                <div className="space-y-3">
                  <UploadRow kind="logo" title="Company logo" path={company.companyLogoPath} canEdit={canEdit} />
                  {/* Individual accounts hold no registration certificate */}
                  {company.businessType !== 'INDIVIDUAL' && (
                    <UploadRow
                      kind="certificate"
                      title="Registration certificate"
                      path={company.registrationCertificatePath}
                      canEdit={canEdit}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

// #endregion

// #region Change request notice

/** What a change request is about, in words. */
const REQUEST_LABEL: Record<string, string> = {
  PROFILE_UPDATE: 'company details',
  CERTIFICATE: 'registration certificate',
  BUSINESS_TYPE: 'business type',
  ACCOUNT_DEACTIVATION: 'account deactivation',
  ACCOUNT_DELETION: 'account deactivation',
  ROLE_UPDATE: 'roles',
  APPROVAL_HIERARCHY: 'approval chain',
}

/**
 * A yellow note while a change waits for approval, or a red one when the newest change was rejected.
 * When the request waits for a step inside the company and the user holds that step's role (from the company's
 * approval chain), Approve / Reject show; the server checks the role again.
 */
function RequestNotice({
  pending,
  latest,
  canEdit,
  chain,
}: {
  pending: ChangeRequest | null
  latest: ChangeRequest | null
  canEdit: boolean
  /** the company's approval chain (role names in order) */
  chain?: string[] | null
}) {
  const { user } = useAuth()
  const [decision, setDecision] = useState<'APPROVE' | 'REJECT' | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  /** "Show approval history" and the timeline under it. */
  const history = (r: ChangeRequest) => (
    <>
      <button type="button" className="mt-2 cursor-pointer text-xs text-brand-dark hover:underline" onClick={() => setShowHistory((v) => !v)}>
        {showHistory ? 'Hide approval history' : 'Show approval history'}
      </button>
      {showHistory && (
        <div className="mt-3 rounded-md bg-white/70 p-3">
          <ApprovalHistory request={r} viewer="company" chain={chain} />
        </div>
      )}
    </>
  )
  const about = (r: ChangeRequest) => REQUEST_LABEL[r.changeType ?? ''] ?? 'company'
  const when = (iso?: string | null) => (iso ? dayjs(iso).format('MMM D, YYYY') : '')
  if (pending) {
    const stage = (pending.approvalStage ?? 'PLATFORM').toUpperCase()
    const myTurn = canEdit && isMyStep(pending, chain, user)
    const waitRole = stageRole(pending, chain)
    // after step 1 comes step 2 when the chain has one, then the platform team
    const nextRole = stage === 'MANAGER' ? (chain ?? DEFAULT_CHAIN)[1] : undefined
    return (
      <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />}>
        <Text size="sm">
          {myTurn ? 'A request to change the ' : 'Your change to the '}
          {about(pending)} is waiting for {myTurn ? 'your approval' : `approval by ${waitRole ? `your company's ${waitRole}` : 'the platform team'}`}
          {pending.createdAt ? ` (sent ${when(pending.createdAt)}${pending.requestedByName ? ` by ${pending.requestedByName}` : ''})` : ''}.
          {myTurn
            ? nextRole
              ? ` If you approve, it goes to the ${nextRole} next, then the platform team.`
              : ' If you approve, it goes to the platform team for the final decision.'
            : ' The details below show what is saved now; you can send another change once this one is decided.'}
        </Text>
        {history(pending)}
        {myTurn && (
          <div className="mt-3 flex gap-2">
            <Button size="xs" color="red" variant="light" onClick={() => setDecision('REJECT')}>
              Reject
            </Button>
            <Button size="xs" color={isDeactivation(pending.changeType) ? 'red' : undefined} onClick={() => setDecision('APPROVE')}>
              Approve
            </Button>
          </div>
        )}
        <InternalReviewDialog
          key={decision ?? 'closed'}
          request={pending}
          action={decision}
          what={about(pending)}
          onClose={() => setDecision(null)}
        />
      </Alert>
    )
  }
  if (latest?.status === 'REJECTED') {
    return (
      <Alert color="red" variant="light" icon={<AppIcon name="circle-x" />}>
        <Text size="sm">
          Your last change to the {about(latest)} was not approved
          {latest.reviewedAt ? ` (${when(latest.reviewedAt)})` : ''}
          {latest.rejectionReason ? `: ${latest.rejectionReason}` : '.'}
        </Text>
        {history(latest)}
      </Alert>
    )
  }
  return null
}

/** The company's own Manager / Admin confirms approving or rejecting a request (optional reason). */
function InternalReviewDialog({
  request,
  action,
  what,
  onClose,
}: {
  request: ChangeRequest
  action: 'APPROVE' | 'REJECT' | null
  what: string
  onClose: () => void
}) {
  const { review } = useCompanyProfileMutations()
  const [reason, setReason] = useState('')
  const reject = action === 'REJECT'
  const deactivation = isDeactivation(request.changeType)

  /** Sends the decision, then a toast. */
  const send = () => {
    if (!action) return
    review.mutate(
      { id: request.id, action, reason: reason.trim() || undefined },
      {
        onSuccess: () => {
          notifySuccess(reject ? `The ${what} request was rejected.` : `You approved the ${what} request. It moves to the next step.`, reject ? 'Request rejected' : 'Request approved')
          onClose()
        },
        onError: (err) => notifyError(err instanceof Error ? err.message : 'The decision could not be saved.'),
      },
    )
  }

  return (
    <Modal opened={!!action} onClose={onClose} title={reject ? 'Reject request' : 'Approve request'} centered>
      <Text size="sm">
        {reject
          ? `Reject the ${what} request? It is closed and nothing changes.`
          : deactivation
            ? 'Approve deactivating the company account? If every step approves, the account is switched off and everyone is signed out.'
            : `Approve the ${what} request? It moves to the next step.`}
      </Text>
      <Textarea
        mt="md"
        label="Reason"
        description="Optional"
        maxLength={500}
        autosize
        minRows={2}
        value={reason}
        onChange={(e) => setReason(e.currentTarget.value)}
      />
      <div className="mt-5 flex justify-end gap-2">
        <Button size="xs" variant="default" onClick={onClose} disabled={review.isPending}>
          Cancel
        </Button>
        <Button size="xs" color={reject || deactivation ? 'red' : undefined} loading={review.isPending} onClick={send}>
          {reject ? 'Reject' : deactivation ? 'Approve deactivation' : 'Approve'}
        </Button>
      </div>
    </Modal>
  )
}

// #endregion

// #region Details form

/** The editable details: business name, phone, location and currency. */
function DetailsForm({
  company,
  canEdit,
  waiting,
}: {
  company: CompanyProfile
  canEdit: boolean
  /** true = a change request is waiting, so a new one cannot be sent yet */
  waiting: boolean
}) {
  const { update } = useCompanyProfileMutations()
  const [values, setValues] = useState<Values>(() => toValues(company))
  const [typeOpen, setTypeOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [errors, setErrors] = useState<Errors>({})

  const saved = toValues(company)
  const dirty = JSON.stringify(trimmed(values)) !== JSON.stringify(trimmed(saved))

  /** Updates one field and clears its message. */
  const set = (key: keyof Values, value: string) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  /** The props every text box shares. */
  const field = (key: Exclude<keyof Values, 'companyCurrency'>) => ({
    size: 'sm' as const,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(key, e.currentTarget.value),
    error: errors[key],
    readOnly: !canEdit,
  })

  /** Checks, then sends the change for approval; the form goes back to what is saved now. */
  const save = () => {
    const found = check(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    update.mutate(trimmed(values), {
      onSuccess: () => {
        setValues(saved)
        notifySuccess('Your changes were sent to the platform team. They apply once approved.', 'Submitted for approval')
      },
      onError: (err) => notifyError(err instanceof Error ? err.message : 'Could not save the profile.'),
    })
  }

  return (
    <div className={`${CARD} p-5`}>
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
          <AppIcon name="building-2" size={20} strokeWidth={1.25} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-base font-semibold text-gray-800">{company.companyBusinessName}</div>
          <div className="text-xs text-gray-500">
            {waiting ? 'A change is waiting for approval' : dirty ? 'You have unsaved changes' : 'No changes'}
          </div>
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <TextInput label="Business name" placeholder="Finsys Tech Solutions Ltd" {...field('companyBusinessName')} />
            {/* changed through its own dialog: a code is sent to the new address first */}
            <TextInput
              label="Company email"
              description={
                canEdit ? (
                  <button type="button" className="cursor-pointer text-brand hover:underline" onClick={() => setEmailOpen(true)}>
                    Change email
                  </button>
                ) : (
                  'The address the company is contacted on'
                )
              }
              size="sm"
              leftSection={<AppIcon name="mail" />}
              value={company.companyEmail}
              disabled
            />
            {/* changed through its own dialog, because becoming a Company needs a certificate */}
            <Select
              label="Business type"
              description={
                canEdit && !waiting ? (
                  <button type="button" className="cursor-pointer text-brand hover:underline" onClick={() => setTypeOpen(true)}>
                    Change business type
                  </button>
                ) : (
                  'Changes need platform approval'
                )
              }
              size="sm"
              data={[
                { value: 'COMPANY', label: 'Company' },
                { value: 'INDIVIDUAL', label: 'Individual' },
              ]}
              value={company.businessType ?? null}
              disabled
            />
            <TextInput
              label="Phone"
              placeholder="+255700000000"
              inputMode="tel"
              leftSection={<AppIcon name="phone" />}
              {...field('companyPhoneNumber')}
            />
          </SimpleGrid>
        </div>

        <div>
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
            <TextInput label="Country" placeholder="Tanzania" {...field('country')} />
            <TextInput label="Region" placeholder="Dar es Salaam" {...field('region')} />
            <TextInput label="District" placeholder="Ilala" {...field('district')} />
          </SimpleGrid>
        </div>

        <div>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <Select
              label="Company currency"
              description="The currency your books are kept in"
              size="sm"
              // a currency saved before this list existed still shows
              data={
                CURRENCIES.some((c) => c.value === values.companyCurrency) || !values.companyCurrency
                  ? CURRENCIES
                  : [...CURRENCIES, { value: values.companyCurrency, label: values.companyCurrency }]
              }
              allowDeselect={false}
              readOnly={!canEdit}
              value={values.companyCurrency}
              onChange={(v) => v && set('companyCurrency', v)}
              error={errors.companyCurrency}
            />
          </SimpleGrid>
        </div>
      </div>

      <EmailChangeDialog key={`email-${emailOpen}`} current={company.companyEmail} opened={emailOpen} onClose={() => setEmailOpen(false)} />
      <BusinessTypeDialog key={String(typeOpen)} company={company} opened={typeOpen} onClose={() => setTypeOpen(false)} />

      {canEdit && (
        <div className="mt-6 flex justify-end gap-2 border-t border-gray-100 pt-4">
          <Button
            size="xs"
            variant="default"
            disabled={!dirty || update.isPending}
            onClick={() => {
              setValues(saved)
              setErrors({})
            }}
          >
            Discard changes
          </Button>
          <Button
            size="xs"
            disabled={!dirty || waiting}
            title={waiting ? 'A change is already waiting for approval' : undefined}
            loading={update.isPending}
            leftSection={<AppIcon name="send" />}
            onClick={save}
          >
            Send for approval
          </Button>
        </div>
      )}
    </div>
  )
}

// #endregion

// #region Email change

/** Seconds before another code can be sent (server rule). */
const RESEND_WAIT = 60
/** A plain email check before the server's own. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Changes the company email: new address -> code emailed to it -> code typed back -> changed. */
function EmailChangeDialog({ current, opened, onClose }: { current: string; opened: boolean; onClose: () => void }) {
  const { requestEmail, verifyEmail } = useCompanyProfileMutations()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string>()
  const [wait, setWait] = useState(0)

  // counts the resend wait down once a second
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  /** Step 1 (and "Resend code"): checks the address and asks the server to email a code to it. */
  const sendCode = () => {
    const next = email.trim()
    if (!EMAIL_RE.test(next)) return setError('Enter a valid email address')
    if (next.toLowerCase() === current.toLowerCase()) return setError('This is already the company email')
    setError(undefined)
    requestEmail.mutate(next, {
      onSuccess: () => {
        setStep('code')
        setWait(RESEND_WAIT)
        setOtp('')
      },
      onError: (err) => setError(err instanceof Error ? err.message : 'The code could not be sent.'),
    })
  }

  /** Step 2: checks the code; on success the email is changed. */
  const confirm = () => {
    if (!/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code')
    setError(undefined)
    verifyEmail.mutate(
      { newEmail: email.trim(), otp },
      {
        onSuccess: () => {
          notifySuccess(`The company email is now ${email.trim()}. A notice was sent to the old address.`, 'Email changed')
          onClose()
        },
        onError: (err) => setError(err instanceof Error ? err.message : 'The code could not be checked.'),
      },
    )
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Change company email" centered>
      {step === 'email' ? (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            sendCode()
          }}
        >
          <Text size="sm">
            We email a 6-digit code to the new address. The email changes once you type that code here. It is now{' '}
            <b>{current}</b>.
          </Text>
          <TextInput
            label="New company email"
            type="email"
            placeholder="company@example.com"
            leftSection={<AppIcon name="mail" />}
            value={email}
            onChange={(e) => {
              setEmail(e.currentTarget.value)
              setError(undefined)
            }}
            error={error}
            data-autofocus
          />
          <div className="flex justify-end gap-2">
            <Button size="xs" variant="default" onClick={onClose} disabled={requestEmail.isPending}>
              Cancel
            </Button>
            <Button size="xs" type="submit" leftSection={<AppIcon name="send" />} loading={requestEmail.isPending}>
              Send code
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            confirm()
          }}
        >
          <Text size="sm">
            Enter the 6-digit code we sent to <b>{email.trim()}</b>. It expires in 5 minutes.
          </Text>
          <TextInput
            label="6-digit code"
            placeholder="123456"
            inputMode="numeric"
            maxLength={6}
            value={otp}
            onChange={(e) => {
              setOtp(e.currentTarget.value.replace(/\D/g, ''))
              setError(undefined)
            }}
            error={error}
            data-autofocus
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-3 text-xs">
              <button type="button" className="cursor-pointer text-gray-500 hover:underline" onClick={() => setStep('email')}>
                Use another email
              </button>
              <button
                type="button"
                className="cursor-pointer text-brand hover:underline disabled:cursor-default disabled:text-gray-400 disabled:no-underline"
                disabled={wait > 0 || requestEmail.isPending}
                onClick={sendCode}
              >
                {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
              </button>
            </div>
            <div className="flex gap-2">
              <Button size="xs" variant="default" onClick={onClose} disabled={verifyEmail.isPending}>
                Cancel
              </Button>
              <Button size="xs" type="submit" loading={verifyEmail.isPending}>
                Confirm
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  )
}

// #endregion

// #region Business type

/** Business types in words. */
const TYPE_LABEL: Record<BusinessType, string> = { COMPANY: 'Company', INDIVIDUAL: 'Individual' }

/** Asks to switch Company <-> Individual; becoming a Company needs a registration certificate. */
function BusinessTypeDialog({ company, opened, onClose }: { company: CompanyProfile; opened: boolean; onClose: () => void }) {
  const { changeType } = useCompanyProfileMutations()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const from: BusinessType = company.businessType === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'COMPANY'
  const to: BusinessType = from === 'COMPANY' ? 'INDIVIDUAL' : 'COMPANY'
  const rule = UPLOADS.certificate
  const needsFile = to === 'COMPANY'

  /** Checks the chosen certificate and keeps it for sending. */
  const choose = (picked?: File) => {
    if (!picked) return
    const found = fileProblem('certificate', picked)
    setProblem(found)
    setFile(found ? null : picked)
  }

  /** Sends the request, then a toast. */
  const send = () =>
    changeType.mutate(
      { businessType: to, certificate: file ?? undefined },
      {
        onSuccess: (res) => {
          notifySuccess(res?.message ?? 'Your business type change was sent to the platform team.', 'Submitted for approval')
          onClose()
        },
        onError: (err) => notifyError(err instanceof Error ? err.message : 'The change could not be sent.'),
      },
    )

  return (
    <Modal opened={opened} onClose={onClose} title="Change business type" centered>
      <div className="space-y-4">
        <Text size="sm">
          Switch from <b>{TYPE_LABEL[from]}</b> to <b>{TYPE_LABEL[to]}</b>? Nothing changes until the platform team
          approves it.
        </Text>

        {needsFile ? (
          <div>
            <Text size="sm" fw={500}>
              Registration certificate
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              Required for a Company · {rule.label}, up to {rule.maxMb} MB
            </Text>
            <input
              ref={input}
              type="file"
              accept={rule.accept}
              className="hidden"
              onChange={(e) => {
                choose(e.currentTarget.files?.[0])
                e.currentTarget.value = ''
              }}
            />
            <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5">
              <AppIcon name="file-check" size={17} />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{file ? file.name : 'No file chosen'}</span>
              <Button size="xs" variant="light" onClick={() => input.current?.click()}>
                {file ? 'Change file' : 'Choose file'}
              </Button>
            </div>
            {problem && (
              <Text size="xs" c="red" mt={4}>
                {problem}
              </Text>
            )}
          </div>
        ) : (
          <Alert color="yellow" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">Once approved, your registration certificate is removed from the account.</Text>
          </Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button size="xs" variant="default" onClick={onClose} disabled={changeType.isPending}>
            Cancel
          </Button>
          <Button
            size="xs"
            leftSection={<AppIcon name="send" />}
            loading={changeType.isPending}
            disabled={needsFile && !file}
            onClick={send}
          >
            Send for approval
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// #endregion

// #region Deactivate account

/** The "danger zone": asks to switch the company account off, confirmed by typing the company's name. */
function DeactivateAccountCard({ company, waiting }: { company: CompanyProfile; waiting: boolean }) {
  const { requestDeactivate } = useCompanyProfileMutations()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const name = company.companyBusinessName
  const matches = typed.trim() === name.trim()
  const individual = company.businessType === 'INDIVIDUAL'

  /** Sends the deactivation request, then a toast. */
  const send = () =>
    requestDeactivate.mutate(undefined, {
      onSuccess: (res) => {
        notifySuccess(res?.message ?? 'Your request to deactivate the account was sent for approval.', 'Request sent')
        setOpen(false)
      },
      onError: (err) => notifyError(err instanceof Error ? err.message : 'The request could not be sent.'),
    })

  return (
    <div className="rounded-md border border-red-200 bg-white p-5 shadow-card">
      <Text size="sm" fw={600} c="red.7" mb={6}>
        Deactivate company account
      </Text>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Text size="xs" c="dimmed" className="max-w-xl">
          Asks to switch the company account off. Once approved, nobody can sign in to it. Nothing is deleted: the
          platform team can switch it back on later.
        </Text>
        <Button
          size="xs"
          color="red"
          variant="light"
          leftSection={<AppIcon name="lock-keyhole" size={14} />}
          disabled={waiting}
          title={waiting ? 'Another change is waiting for approval' : undefined}
          onClick={() => {
            setTyped('')
            setOpen(true)
          }}
        >
          Deactivate account
        </Button>
      </div>

      <Modal opened={open} onClose={() => setOpen(false)} title="Deactivate company account?" centered size="sm">
        <div className="space-y-3">
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="xs">
              Once approved, <b>{name}</b> is switched off and every user is signed out. Nobody can sign in until the
              platform team switches it back on. Your data is kept.
            </Text>
          </Alert>
          <Text size="xs" c="dimmed">
            {individual
              ? 'This request goes to the platform team for approval.'
              : "This request is approved by your company's Manager, then your Admin, then the platform team."}
          </Text>
          <TextInput
            label={`Type "${name}" to confirm`}
            size="sm"
            value={typed}
            onChange={(e) => setTyped(e.currentTarget.value)}
            data-autofocus
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button size="xs" variant="default" onClick={() => setOpen(false)} disabled={requestDeactivate.isPending}>
              Cancel
            </Button>
            <Button size="xs" color="red" disabled={!matches} loading={requestDeactivate.isPending} onClick={send}>
              Send deactivation request
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// #endregion

// #region Registration details

/** What was set at registration; only the platform can change these. */
function RegistrationCard({ company }: { company: CompanyProfile }) {
  /** One label / value line. */
  const line = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2 text-sm last:border-b-0">
      <span className="shrink-0 text-gray-500">{label}</span>
      <span className="min-w-0 truncate text-right font-medium text-gray-800">{value}</span>
    </div>
  )
  return (
    <div className={`${CARD} p-5`}>
      <SectionTitle>Registration</SectionTitle>
      {line('TIN', company.tinNumber || 'Not set')}
      {line(
        'Approval',
        <Badge size="sm" variant="light" color={statusColor(company.approvalStatus)}>
          {words(company.approvalStatus)}
        </Badge>,
      )}
      {line(
        'Status',
        <Badge size="sm" variant="light" color={statusColor(company.companyStatus)}>
          {words(company.companyStatus)}
        </Badge>,
      )}
      {line('Registered', company.createdAt ? dayjs(company.createdAt).format('D MMM YYYY') : 'Not set')}
      <Text size="xs" c="dimmed" mt="xs">
        These were set when the company registered. Contact the platform support team to change them.
      </Text>
    </div>
  )
}

// #endregion

// #region Uploads

/** A browser link for a downloaded file, freed again when the file changes or the row goes away. */
function useFileUrl(file: Blob | null | undefined) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return url
}

/** One upload: what is on file now (the logo as a picture, the certificate with "View"), and Upload / Replace. */
function UploadRow({
  kind,
  title,
  path,
  canEdit,
}: {
  kind: keyof typeof UPLOADS
  title: string
  path?: string | null
  canEdit: boolean
}) {
  const { upload } = useCompanyProfileMutations()
  const input = useRef<HTMLInputElement>(null)
  const rule = UPLOADS[kind]
  const busy = upload.isPending
  const { data: stored, isLoading: loadingFile } = useCompanyFile(kind, !!path)
  const url = useFileUrl(stored)

  /** Checks the chosen file, then uploads it. */
  const choose = (file?: File) => {
    if (!file) return
    const problem = fileProblem(kind, file)
    if (problem) {
      notifyError(`${title}: ${problem}.`, 'File not accepted')
      return
    }
    upload.mutate(
      { kind, file },
      {
        // a new certificate waits for the platform admin, the server's message says so
        onSuccess: (res) => notifySuccess(res?.message ?? `${title} uploaded (${file.name}).`, 'File uploaded'),
        onError: (err) => notifyError(`${title}: ${err instanceof Error ? err.message : 'the upload failed.'}`, 'Upload failed'),
      },
    )
  }

  return (
    <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-100 text-gray-500">
        {kind === 'logo' && url ? (
          <img src={url} alt="Company logo" className="h-full w-full object-contain" />
        ) : (
          <AppIcon name={kind === 'logo' ? 'building-2' : 'file-check'} size={17} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-gray-800">{title}</div>
        <div className="truncate text-xs text-gray-500">
          {path ? (
            <span className="text-green-600">On file</span>
          ) : (
            `Not uploaded · ${rule.label}, up to ${rule.maxMb} MB`
          )}
        </div>
      </div>
      {/* the certificate opens in a new tab (the browser shows PDFs and pictures itself) */}
      {kind === 'certificate' && path && (
        <Button
          size="xs"
          variant="default"
          loading={loadingFile}
          disabled={!url}
          onClick={() => url && window.open(url, '_blank', 'noopener')}
        >
          View
        </Button>
      )}
      {canEdit && (
        <>
          <input
            ref={input}
            type="file"
            accept={rule.accept}
            className="hidden"
            onChange={(e) => {
              choose(e.currentTarget.files?.[0])
              e.currentTarget.value = ''
            }}
          />
          <Button size="xs" variant="light" loading={busy} onClick={() => input.current?.click()}>
            {path ? 'Replace' : 'Upload'}
          </Button>
        </>
      )}
    </div>
  )
}

// #endregion
