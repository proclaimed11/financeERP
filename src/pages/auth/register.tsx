/**
 * ==========================================================================================
 *  REGISTER PAGE: a new company signs up in 3 steps and gets its first (admin) user
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Register}: shows the steps, with {@link RegisterGuide} explaining them on the side
 *   2. {@link companySchema}: step 1 picks Company or Individual and checks the details;
 *      {@link certificateError} checks the certificate file (Company only)
 *   3. {@link adminSchema}: step 2 checks the admin details, then {@link toRegisterBody} sends everything
 *      (registerCompanyRequest), and the server emails a code to the company email
 *   4. {@link codeSchema}: step 3 checks the code and sends it (verifyCompanyOtpRequest);
 *      the server creates the company and the admin user. "Resend code" asks for a new one
 *   5. Done: Individual can sign in now; Company waits for a platform admin's approval
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon, stepIcon } from '../../components/appIcon'
import { BrandLogo } from '../../components/brandLogo'
import logoMark from '../../assets/erplogo-mark.png'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Alert,
  Button,
  FileInput,
  Group,
  PasswordInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stepper,
  Text,
  TextInput,
} from '@mantine/core'
import { z } from 'zod'
import { AuthLayout } from './authLayout'
import { validateForm, type FieldErrors } from '../../utils/zodErrors'
import {
  registerCompanyRequest,
  resendCompanyOtpRequest,
  verifyCompanyOtpRequest,
  type RegisterCompanyBody,
} from '../../api/companies'

// #region Form rules and empty values

/** The registration API asks for an admin password of at least 12 characters. */
const REGISTER_MIN_PASSWORD = 12
/** Seconds to wait before another code can be requested (server rule). */
const RESEND_WAIT_SECONDS = 60
/** A NIDA number has 20 digits, shown on the card in groups of 8-5-5-2. */
const NIDA_LENGTH = 20
const NIDA_GROUPS = [8, 5, 5, 2]
/** Only the digits of a NIDA number (what the server receives). */
const nidaDigits = (v: string) => v.replace(/\D/g, '').slice(0, NIDA_LENGTH)
/** Shows a NIDA number like the card: 19900101-12345-00001-25. */
function formatNida(v: string) {
  let rest = nidaDigits(v)
  const parts: string[] = []
  for (const size of NIDA_GROUPS) {
    if (!rest) break
    parts.push(rest.slice(0, size))
    rest = rest.slice(size)
  }
  return parts.join('-')
}
/** Certificate rules (server): PNG, JPEG or PDF, up to 5 MB. */
const CERT_TYPES = ['image/png', 'image/jpeg', 'application/pdf']
const CERT_MAX_MB = 5
/** Problem with the certificate, or undefined when it is fine. */
function certificateError(file: File | null): string | undefined {
  if (!file) return 'Upload the business registration certificate'
  if (!CERT_TYPES.includes(file.type)) return 'The certificate must be a PNG, JPEG or PDF file'
  if (file.size > CERT_MAX_MB * 1024 * 1024) return `The certificate must be ${CERT_MAX_MB} MB or smaller`
  return undefined
}
/** File size in readable form, e.g. "1.2 MB" or "350 KB". */
const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
/** A required email field. */
const email = (what: string) => z.string().trim().min(1, `Enter the ${what}`).email('Enter a valid email address')

/** Step 1 rules: company details. */
const companySchema = z.object({
  businessType: z.enum(['COMPANY', 'INDIVIDUAL']),
  companyBusinessName: z.string().trim().min(1, 'Enter the business name'),
  companyEmail: email('company email'),
  tinNumber: z
    .string()
    .trim()
    .min(1, 'Enter the TIN number')
    .regex(/^\d{9}$/, 'TIN number must be exactly 9 digits'),
  companyPhoneNumber: z.string().trim(),
  applicantName: z.string().trim(),
  applicantNidaNumber: z
    .string()
    .trim()
    .refine((v) => v === '' || nidaDigits(v).length === NIDA_LENGTH, `NIDA number must be ${NIDA_LENGTH} digits`),
  country: z.string().trim(),
  region: z.string().trim(),
  district: z.string().trim(),
  companyCurrency: z.enum(['TZS', 'USD'], { message: 'Choose TZS or USD' }),
})
type CompanyValues = z.infer<typeof companySchema>

/** Step 2 rules: the admin account. */
const adminSchema = z
  .object({
    adminFirstName: z.string().trim().min(1, 'Enter the first name'),
    adminMiddleName: z.string().trim(),
    adminLastName: z.string().trim().min(1, 'Enter the last name'),
    adminEmail: email('admin email'),
    adminPhoneNumber: z.string().trim(),
    adminPosition: z.string().trim(),
    adminPassword: z
      .string()
      .min(REGISTER_MIN_PASSWORD, `Password must be at least ${REGISTER_MIN_PASSWORD} characters`),
    confirm: z.string(),
  })
  .refine((v) => v.adminPassword === v.confirm, { path: ['confirm'], message: 'The two passwords do not match' })
type AdminValues = z.infer<typeof adminSchema>

/** Step 3 rule: a 6-digit code. */
const codeSchema = z.object({ otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') })

/** Empty company form. */
const emptyCompany: CompanyValues = {
  businessType: 'COMPANY',
  companyBusinessName: '',
  companyEmail: '',
  tinNumber: '',
  companyPhoneNumber: '',
  applicantName: '',
  applicantNidaNumber: '',
  country: 'Tanzania',
  region: '',
  district: '',
  companyCurrency: 'TZS',
}

/** Empty admin form. */
const emptyAdmin: AdminValues = {
  adminFirstName: '',
  adminMiddleName: '',
  adminLastName: '',
  adminEmail: '',
  adminPhoneNumber: '',
  adminPosition: '',
  adminPassword: '',
  confirm: '',
}

/** Joins both forms into what the server expects; empty optional fields are left out. */
function toRegisterBody(company: CompanyValues, admin: AdminValues): RegisterCompanyBody {
  const all: Record<string, string> = { ...company, ...admin }
  delete all.confirm
  all.applicantNidaNumber = nidaDigits(all.applicantNidaNumber)
  return Object.fromEntries(
    Object.entries(all).map(([k, v]) => [k, k === 'adminPassword' ? v : v.trim()]).filter(([, v]) => v !== ''),
  ) as RegisterCompanyBody
}

/** Readable text from any thrown error. */
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')

// #endregion

// #region Side guide

/** The walkthrough beside the form: what each step needs. */
const GUIDE = [
  {
    title: 'Company details',
    text: 'Company or Individual, then business name, company email and TIN number. A Company also uploads its registration certificate.',
  },
  {
    title: 'Admin account',
    text: 'The first user. They sign in with this email and can then invite the rest of your team.',
  },
  {
    title: 'Verify the email',
    text: 'We email a 6-digit code to the company email. It expires in 5 minutes, so keep that inbox open.',
  },
]

/** The side panel: logo, the 3 steps (current one highlighted) and a checklist. */
function RegisterGuide({ step }: { step: number }) {
  return (
    <div className="flex h-full flex-col">
      <img
        src={logoMark}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 -right-12 h-72 w-72 object-contain opacity-[0.07]"
      />

      <BrandLogo size={32} className="relative mb-6" />

      <Text size="xs" fw={600} tt="uppercase" c="dimmed" className="relative">
        How registration works
      </Text>
      <Text size="lg" fw={700} mt={4} className="relative">
        Set up your company in 3 steps
      </Text>

      <ol className="relative mt-6 space-y-5">
        {GUIDE.map((g, i) => {
          const done = step > i
          const current = step === i
          return (
            <li key={g.title} className="flex gap-3">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  done || current ? 'bg-brand text-white' : 'border border-gray-300 bg-white text-gray-500'
                }`}
              >
                {done ? <AppIcon name="check" size={14} /> : i + 1}
              </span>
              <div className={current || done ? '' : 'opacity-60'}>
                <Text size="sm" fw={600}>
                  {g.title}
                </Text>
                <Text size="xs" c="dimmed" mt={2}>
                  {g.text}
                </Text>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="relative mt-6 rounded-lg border border-gray-200 bg-white p-4 sm:mt-auto">
        <Text size="xs" fw={600} mb={6}>
          Have these ready
        </Text>
        <ul className="space-y-1.5">
          {[
            'Your TIN number',
            'Registration certificate (Company only): PNG, JPEG or PDF, up to 5 MB',
            'Access to the company email inbox',
            'A password of at least 12 characters',
          ].map((item) => (
            <li key={item} className="flex items-center gap-2 text-xs text-gray-600">
              <AppIcon name="circle-check" size={13} className="shrink-0 text-brand-dark" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

// #endregion

// #region Register page

/** The register page: company -> admin -> email code -> done. */
export function Register() {
  const navigate = useNavigate()
  // 0 company, 1 admin account, 2 email code, 3 done
  const [step, setStep] = useState(0)
  const [company, setCompany] = useState(emptyCompany)
  const [admin, setAdmin] = useState(emptyAdmin)
  const [otp, setOtp] = useState('')
  const [companyErrors, setCompanyErrors] = useState<FieldErrors<CompanyValues>>({})
  const [adminErrors, setAdminErrors] = useState<FieldErrors<AdminValues>>({})
  const [otpError, setOtpError] = useState<string>()
  const [serverError, setServerError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [resendWait, setResendWait] = useState(0)
  const [certificate, setCertificate] = useState<File | null>(null)
  const [certError, setCertError] = useState<string>()
  /** Set after verifying: APPROVED can sign in now, anything else waits for review. */
  const [approvalStatus, setApprovalStatus] = useState<string>()
  const isCompany = company.businessType === 'COMPANY'
  /** A temporary link to the chosen certificate, for "Preview". */
  const certificateUrl = useMemo(() => (certificate ? URL.createObjectURL(certificate) : undefined), [certificate])

  // frees the old temporary link when the file changes or the page closes
  useEffect(() => () => {
    if (certificateUrl) URL.revokeObjectURL(certificateUrl)
  }, [certificateUrl])

  // counts the resend wait down by one every second
  useEffect(() => {
    if (resendWait <= 0) return
    const t = setTimeout(() => setResendWait((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendWait])

  /** Moves to another step and clears old messages. */
  const goTo = (next: number) => {
    setServerError(undefined)
    setNotice(undefined)
    setStep(next)
  }

  /** One text field bound to the company values. */
  const companyField = (key: keyof CompanyValues) => ({
    value: company[key],
    error: companyErrors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value
      setCompany((c) => ({ ...c, [key]: value }))
      setCompanyErrors((x) => ({ ...x, [key]: undefined }))
    },
  })
  /** One text field bound to the admin values. */
  const adminField = (key: keyof AdminValues) => ({
    value: admin[key],
    error: adminErrors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value
      setAdmin((a) => ({ ...a, [key]: value }))
      setAdminErrors((x) => ({ ...x, [key]: undefined }))
    },
  })

  /** Step 1: check the company details and move on. */
  const submitCompany = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<CompanyValues>(companySchema, company)
    const certProblem = isCompany ? certificateError(certificate) : undefined
    setCompanyErrors(result.errors ?? {})
    setCertError(certProblem)
    if (result.errors || certProblem) return
    goTo(1)
  }

  /** Step 2: check the admin details, then send the registration. */
  const submitAdmin = async (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<AdminValues>(adminSchema, admin)
    if (result.errors) return setAdminErrors(result.errors)
    setAdminErrors({})
    setServerError(undefined)
    setBusy(true)
    try {
      await registerCompanyRequest(toRegisterBody(company, admin), isCompany ? certificate : null)
      setOtp('')
      setResendWait(RESEND_WAIT_SECONDS)
      goTo(2)
    } catch (err) {
      setServerError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  /** Step 3: check the code, then send it to finish. */
  const submitCode = async (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ otp: string }>(codeSchema, { otp })
    if (result.errors) return setOtpError(result.errors.otp)
    setOtpError(undefined)
    setServerError(undefined)
    setBusy(true)
    try {
      const profile = await verifyCompanyOtpRequest(company.companyEmail.trim(), otp)
      setApprovalStatus(profile.approvalStatus ?? undefined)
      goTo(3)
    } catch (err) {
      setServerError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  /** "Resend code": asks the server for a new code. */
  const resendCode = async () => {
    setServerError(undefined)
    setNotice(undefined)
    setBusy(true)
    try {
      await resendCompanyOtpRequest(company.companyEmail.trim())
      setNotice('A new code is on its way. Check the company inbox.')
      setResendWait(RESEND_WAIT_SECONDS)
    } catch (err) {
      setServerError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const titles = [
    { icon: 'building-2', title: 'Register your company', text: 'Step 1 of 3: tell us about the business.' },
    { icon: 'user-round', title: 'Create the admin account', text: 'Step 2 of 3: the first user, who manages everyone else.' },
    { icon: 'mail', title: 'Verify the company email', text: `Step 3 of 3: enter the 6-digit code we sent to ${company.companyEmail}.` },
    approvalStatus === 'APPROVED'
      ? { icon: 'circle-check', title: 'Registration complete', text: 'Your account is ready.' }
      : { icon: 'hourglass', title: 'Waiting for approval', text: 'Your email is verified. Our team now reviews your company.' },
  ] as const
  const header = titles[step]

  return (
    <AuthLayout aside={<RegisterGuide step={step} />}>
      <div className="w-full">
        <div className="mb-5 text-center">
          <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
            <AppIcon name={header.icon} size={24} strokeWidth={1.5} />
          </div>
          <Text size="md" fw={600} mt="sm">
            {header.title}
          </Text>
          <Text size="sm" c="dimmed" mt={4}>
            {header.text}
          </Text>
        </div>

        {step < 3 && (
          <Stepper
            active={step}
            size="xs"
            color="brand"
            className="app-stepper"
            mb="lg"
            allowNextStepsSelect={false}
            onStepClick={(s) => !busy && step < 2 && goTo(s)}
          >
            <Stepper.Step label="Company" {...stepIcon('building-2')} />
            <Stepper.Step label="Admin" {...stepIcon('user-round')} />
            <Stepper.Step label="Verify" {...stepIcon('mail')} />
          </Stepper>
        )}

        {serverError && (
          <Alert color="red" variant="light" mb="md" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{serverError}</Text>
          </Alert>
        )}

        {step === 0 && (
          <form onSubmit={submitCompany} noValidate className="space-y-3">
            <div>
              <Text size="sm" fw={500} mb={4}>
                Registering as
              </Text>
              <SegmentedControl
                fullWidth
                color="brand"
                styles={{
                  root: { backgroundColor: 'white', border: '1px solid var(--mantine-color-brand-filled)' },
                }}
                value={company.businessType}
                onChange={(v) => {
                  setCompany((c) => ({ ...c, businessType: v as CompanyValues['businessType'] }))
                  setCertificate(null)
                  setCertError(undefined)
                }}
                data={[
                  { value: 'COMPANY', label: 'Company' },
                  { value: 'INDIVIDUAL', label: 'Individual' },
                ]}
              />
              <Text size="xs" c="dimmed" mt={4}>
                {isCompany
                  ? 'Needs a registration certificate. You can sign in once our team approves the company.'
                  : 'No certificate needed. You can sign in right after verifying the email, as the only user.'}
              </Text>
            </div>
            <TextInput label="Business name" withAsterisk placeholder="Test Trading Co" autoFocus {...companyField('companyBusinessName')} />
            <TextInput label="Company email" withAsterisk type="email" placeholder="company@example.com" description="The verification code is sent here" leftSection={<AppIcon name="mail" />} {...companyField('companyEmail')} />
            <SimpleGrid cols={2} spacing="sm">
              <TextInput
                label="TIN number"
                withAsterisk
                placeholder="123456789"
                maxLength={9}
                inputMode="numeric"
                {...companyField('tinNumber')}
              />
              <TextInput label="Company phone" placeholder="+255700000000" {...companyField('companyPhoneNumber')} />
              <TextInput label="Applicant name" placeholder="Jane Doe" {...companyField('applicantName')} />
              <TextInput
                label="Applicant NIDA number"
                placeholder="19900101-12345-00001-25"
                inputMode="numeric"
                {...companyField('applicantNidaNumber')}
                onChange={(e) => {
                  const value = formatNida(e.currentTarget.value)
                  setCompany((c) => ({ ...c, applicantNidaNumber: value }))
                  setCompanyErrors((x) => ({ ...x, applicantNidaNumber: undefined }))
                }}
              />
              <TextInput label="Country" {...companyField('country')} />
              <TextInput label="Region" placeholder="Dar es Salaam" {...companyField('region')} />
              <TextInput label="District" placeholder="Ilala" {...companyField('district')} />
              <Select
                label="Currency"
                data={[
                  { value: 'TZS', label: 'TZS · Tanzanian shilling' },
                  { value: 'USD', label: 'USD · US dollar' },
                ]}
                allowDeselect={false}
                value={company.companyCurrency}
                onChange={(v) => v && setCompany((c) => ({ ...c, companyCurrency: v as CompanyValues['companyCurrency'] }))}
                error={companyErrors.companyCurrency}
              />
            </SimpleGrid>
            {isCompany && (
              <FileInput
                label="Registration certificate"
                withAsterisk
                placeholder="Choose file"
                accept={CERT_TYPES.join(',')}
                clearable
                leftSection={<AppIcon name="upload" />}
                value={certificate}
                onChange={(file) => {
                  setCertificate(file)
                  setCertError(undefined)
                }}
                error={certError}
                inputWrapperOrder={['label', 'input', 'description', 'error']}
                description={
                  certificate && certificateUrl ? (
                    <span className="flex items-center justify-between gap-2">
                      <span>
                        {fileSize(certificate.size)} of {CERT_MAX_MB} MB max
                      </span>
                      <a href={certificateUrl} target="_blank" rel="noreferrer" className="text-brand-dark hover:underline">
                        Preview
                      </a>
                    </span>
                  ) : (
                    `PNG, JPEG or PDF, up to ${CERT_MAX_MB} MB`
                  )
                }
              />
            )}
            <Button type="submit" fullWidth rightSection={<AppIcon name="chevron-right" />}>
              Continue
            </Button>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={submitAdmin} noValidate className="space-y-3">
            <SimpleGrid cols={2} spacing="sm">
              <TextInput label="First name" withAsterisk autoFocus {...adminField('adminFirstName')} />
              <TextInput label="Middle name" {...adminField('adminMiddleName')} />
              <TextInput label="Last name" withAsterisk {...adminField('adminLastName')} />
              <TextInput label="Position" placeholder="Director" {...adminField('adminPosition')} />
            </SimpleGrid>
            <TextInput label="Admin email" withAsterisk type="email" placeholder="you@example.com" description="Used to sign in" leftSection={<AppIcon name="mail" />} {...adminField('adminEmail')} />
            <TextInput label="Admin phone" placeholder="+255700000001" {...adminField('adminPhoneNumber')} />
            <PasswordInput label="Password" withAsterisk description={`At least ${REGISTER_MIN_PASSWORD} characters`} autoComplete="new-password" leftSection={<AppIcon name="lock-keyhole" />} {...adminField('adminPassword')} />
            <PasswordInput label="Confirm password" withAsterisk autoComplete="new-password" leftSection={<AppIcon name="lock-keyhole" />} {...adminField('confirm')} />
            <Group grow>
              <Button variant="default" leftSection={<AppIcon name="arrow-left" />} onClick={() => goTo(0)} disabled={busy}>
                Back
              </Button>
              <Button type="submit" loading={busy}>
                Register
              </Button>
            </Group>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitCode} noValidate className="space-y-4">
            <TextInput
              label="6-digit code"
              description="Expires 5 minutes after it was sent"
              placeholder="000000"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              styles={{ input: { letterSpacing: 8, textAlign: 'center', fontSize: 18 } }}
              value={otp}
              onChange={(e) => {
                setOtp(e.currentTarget.value.replace(/\D/g, ''))
                setOtpError(undefined)
              }}
              error={otpError}
            />
            {notice && (
              <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
                <Text size="sm">{notice}</Text>
              </Alert>
            )}
            <Button type="submit" fullWidth loading={busy}>
              Verify and finish
            </Button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" className="text-brand-dark hover:underline disabled:opacity-50" disabled={busy} onClick={() => goTo(1)}>
                Change details
              </button>
              <button
                type="button"
                className="text-brand-dark hover:underline disabled:cursor-not-allowed disabled:text-gray-400 disabled:no-underline"
                disabled={busy || resendWait > 0}
                onClick={resendCode}
              >
                {resendWait > 0 ? `Resend code in ${resendWait}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {approvalStatus === 'APPROVED' ? (
              <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
                <Text size="sm">{company.companyBusinessName} is active.</Text>
                <Text size="xs" c="dimmed" mt={4}>
                  Sign in as {admin.adminEmail} with the password you just chose.
                </Text>
              </Alert>
            ) : (
              <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />}>
                <Text size="sm">{company.companyBusinessName} is waiting for approval.</Text>
                <Text size="xs" c="dimmed" mt={4}>
                  A platform admin checks your certificate and approves the company. After that, sign in as{' '}
                  {admin.adminEmail} with the password you just chose.
                </Text>
              </Alert>
            )}
            <Button fullWidth onClick={() => navigate('/login', { replace: true })}>
              Go to sign in
            </Button>
          </div>
        )}

        {step < 3 && (
          <div className="mt-5 text-center text-xs">
            <span className="text-gray-500">Already registered? </span>
            <Link to="/login" className="text-brand-dark no-underline hover:underline">
              Sign in
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  )
}

// #endregion
