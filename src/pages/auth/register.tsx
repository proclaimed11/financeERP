import { AppIcon, stepIcon } from '../../components/appIcon'
import { BrandLogo } from '../../components/brandLogo'
import logoMark from '../../assets/erplogo-mark.png'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Group, PasswordInput, Select, SimpleGrid, Stepper, Text, TextInput } from '@mantine/core'
import { z } from 'zod'
import { AuthLayout } from './authLayout'
import { validateForm, type FieldErrors } from '../../utils/zodErrors'

// UI ONLY: nothing is sent to a server yet. Each step checks its fields and moves on.
// Later: step 2 -> POST /api/v1/companies/register, step 3 -> POST /api/v1/companies/verify-email-otp,
// "Resend code" -> POST /api/v1/companies/resend-email-otp

// the registration API asks for an admin password of at least 12 characters
const REGISTER_MIN_PASSWORD = 12
const email = (what: string) => z.string().trim().min(1, `Enter the ${what}`).email('Enter a valid email address')

const companySchema = z.object({
  companyBusinessName: z.string().trim().min(1, 'Enter the business name'),
  companyEmail: email('company email'),
  tinNumber: z.string().trim().min(1, 'Enter the TIN number'),
  companyPhoneNumber: z.string().trim(),
  applicantName: z.string().trim(),
  applicantNidaNumber: z.string().trim(),
  country: z.string().trim(),
  region: z.string().trim(),
  district: z.string().trim(),
  companyCurrency: z.enum(['TZS', 'USD'], { message: 'Choose TZS or USD' }),
})
type CompanyValues = z.infer<typeof companySchema>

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

const codeSchema = z.object({ otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') })

const emptyCompany: CompanyValues = {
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

// the walkthrough beside the form: what each step needs, with the current step highlighted
const GUIDE = [
  {
    title: 'Company details',
    text: 'Business name, company email and TIN number. The rest (phone, location, currency) can be changed later.',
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

function RegisterGuide({ step }: { step: number }) {
  return (
    <div className="flex h-full flex-col">
      {/* watermark: a large, faint copy of the system logo in the corner, purely decorative */}
      <img
        src={logoMark}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-12 -right-12 h-72 w-72 object-contain opacity-[0.07]"
      />

      {/* the system logo, same as the landing page's top bar */}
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
  const [resent, setResent] = useState(false)

  // one text field bound to the company or admin values, clearing its error when typed in
  const companyField = (key: keyof CompanyValues) => ({
    value: company[key],
    error: companyErrors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value
      setCompany((c) => ({ ...c, [key]: value }))
      setCompanyErrors((x) => ({ ...x, [key]: undefined }))
    },
  })
  const adminField = (key: keyof AdminValues) => ({
    value: admin[key],
    error: adminErrors[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.currentTarget.value
      setAdmin((a) => ({ ...a, [key]: value }))
      setAdminErrors((x) => ({ ...x, [key]: undefined }))
    },
  })

  const submitCompany = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<CompanyValues>(companySchema, company)
    if (result.errors) return setCompanyErrors(result.errors)
    setCompanyErrors({})
    setStep(1)
  }

  const submitAdmin = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<AdminValues>(adminSchema, admin)
    if (result.errors) return setAdminErrors(result.errors)
    setAdminErrors({})
    // later: send the registration here, the server then emails the code to the company email
    setStep(2)
  }

  const submitCode = (e: FormEvent) => {
    e.preventDefault()
    const result = validateForm<{ otp: string }>(codeSchema, { otp })
    if (result.errors) return setOtpError(result.errors.otp)
    setOtpError(undefined)
    // later: verify the code here, the server then creates the company and the admin user
    setStep(3)
  }

  const titles = [
    { icon: 'building-2', title: 'Register your company', text: 'Step 1 of 3: tell us about the business.' },
    { icon: 'user-round', title: 'Create the admin account', text: 'Step 2 of 3: the first user, who manages everyone else.' },
    { icon: 'mail', title: 'Verify the company email', text: `Step 3 of 3: enter the 6-digit code we sent to ${company.companyEmail}.` },
    { icon: 'circle-check', title: 'Company registered', text: 'Your company and admin account are ready.' },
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
          // the app's shared stepper look (src/index.css .app-stepper), same as New Applicant / New Loan Application
          <Stepper
            active={step}
            size="xs"
            color="brand"
            className="app-stepper"
            mb="lg"
            allowNextStepsSelect={false}
            onStepClick={setStep}
          >
            <Stepper.Step label="Company" {...stepIcon('building-2')} />
            <Stepper.Step label="Admin" {...stepIcon('user-round')} />
            <Stepper.Step label="Verify" {...stepIcon('mail')} />
          </Stepper>
        )}

        {step === 0 && (
          <form onSubmit={submitCompany} noValidate className="space-y-3">
            <TextInput label="Business name" withAsterisk placeholder="Test Finance Co" autoFocus {...companyField('companyBusinessName')} />
            <TextInput label="Company email" withAsterisk type="email" placeholder="company@example.com" description="The verification code is sent here" leftSection={<AppIcon name="mail" />} {...companyField('companyEmail')} />
            <SimpleGrid cols={2} spacing="sm">
              <TextInput label="TIN number" withAsterisk placeholder="123456789" {...companyField('tinNumber')} />
              <TextInput label="Company phone" placeholder="+255700000000" {...companyField('companyPhoneNumber')} />
              <TextInput label="Applicant name" placeholder="Jane Doe" {...companyField('applicantName')} />
              <TextInput label="Applicant NIDA number" placeholder="NIDA number" {...companyField('applicantNidaNumber')} />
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
                onChange={(v) => v && setCompany((c) => ({ ...c, companyCurrency: v }))}
                error={companyErrors.companyCurrency}
              />
            </SimpleGrid>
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
              <Button variant="default" leftSection={<AppIcon name="arrow-left" />} onClick={() => setStep(0)}>
                Back
              </Button>
              <Button type="submit">Register</Button>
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
            {resent && (
              <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
                <Text size="sm">A new code is on its way. You can ask again in 60 seconds.</Text>
              </Alert>
            )}
            <Button type="submit" fullWidth>
              Verify and finish
            </Button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" className="text-brand-dark hover:underline" onClick={() => setStep(1)}>
                Change details
              </button>
              {/* later: resend the code here */}
              <button type="button" className="text-brand-dark hover:underline" onClick={() => setResent(true)}>
                Resend code
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <Alert color="green" variant="light" icon={<AppIcon name="circle-check" />}>
              <Text size="sm">{company.companyBusinessName} is active.</Text>
              <Text size="xs" c="dimmed" mt={4}>
                Sign in as {admin.adminEmail} with the password you just chose.
              </Text>
            </Alert>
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
