/**
 * ==========================================================================================
 *  COMPANY PROFILE: the company's own details, read from and saved to the real backend
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link CompanyProfilePage}: loads the signed-in user's company ({@link useMyCompany})
 *   2. {@link DetailsForm}: name, phone, country, region, district and currency; checked, then saved
 *      (the company email and business type are shown but locked until the backend can save them)
 *      ({@link useCompanyProfileMutations}.update); only roles with Company Profile -> Edit can change them
 *   3. {@link RegistrationCard}: what was fixed at registration (email, TIN, type, status), read-only
 *   4. {@link PlanCard}: the subscription plan, with "Upgrade plan" (needs Subscription -> View / Edit)
 *   5. {@link UploadRow}: uploads the logo (PNG/JPG) or the registration certificate (PDF)
 *   6. {@link DeleteAccountCard}: "Delete company account" with a typed confirmation (screen only for now: the
 *      final button stays off until the backend provides the endpoint)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Modal, Select, SimpleGrid, Skeleton, Text, TextInput } from '@mantine/core'
import dayjs from 'dayjs'
import { AppIcon } from '../../../../components/appIcon'
import { DashboardLayout } from '../../../../components/layout/dashboardLayout'
import { useCompanyProfileMutations, useMyCompany, type CompanyProfile, type UpdateCompanyBody } from '../../../../api/companies'
import { CURRENCIES, UPLOADS, fileProblem, isPhone } from './companyProfileData'
import { usePageAccess } from '../../../auth/usePageAccess'
import { PlanCard } from './planCard'

// #region Pieces

/** The white card look. */
const CARD = 'rounded-md bg-white shadow-card'

/** The banner at the top of the page. */
type Notice = { text: string; color: 'green' | 'red' } | null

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

/** The file name at the end of a stored path, e.g. ".../logos/abc.png" -> "abc.png". */
const fileName = (path: string) => path.split(/[\\/]/).pop() || path

// #endregion

// #region Page

/** The Company Profile page. */
export function CompanyProfilePage() {
  const { data: company, isLoading, error } = useMyCompany()
  const { canEdit, canDelete } = usePageAccess('administration', 'company-profile')
  const [notice, setNotice] = useState<Notice>(null)

  // success banners fade away on their own
  useEffect(() => {
    if (notice?.color !== 'green') return
    const t = setTimeout(() => setNotice(null), 9000)
    return () => clearTimeout(t)
  }, [notice])

  return (
    <DashboardLayout
      title="Company Profile"
      subtitle="Your company's details, as registered and shown across the system"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Administration' }, { label: 'Company Profile' }]}
    >
      <div className="space-y-4">
        {notice && (
          <Alert
            color={notice.color}
            variant="light"
            withCloseButton
            onClose={() => setNotice(null)}
            icon={<AppIcon name={notice.color === 'green' ? 'circle-check' : 'circle-x'} />}
          >
            <Text size="sm">{notice.text}</Text>
          </Alert>
        )}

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
                  <Text size="sm">Your role can view these details but not change them.</Text>
                </Alert>
              )}
              {/* rebuilt when another company is loaded, so the form always starts from the saved details */}
              <DetailsForm key={company.id} company={company} canEdit={canEdit} onNotice={setNotice} />
              {canDelete && <DeleteAccountCard companyName={company.companyBusinessName} />}
            </div>
            <div className="space-y-4">
              <PlanCard onNotice={setNotice} />
              <RegistrationCard company={company} />
              <div className={`${CARD} p-5`}>
                <SectionTitle>Documents</SectionTitle>
                <div className="space-y-3">
                  <UploadRow kind="logo" title="Company logo" path={company.companyLogoPath} canEdit={canEdit} onNotice={setNotice} />
                  <UploadRow
                    kind="certificate"
                    title="Registration certificate"
                    path={company.registrationCertificatePath}
                    canEdit={canEdit}
                    onNotice={setNotice}
                  />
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

// #region Details form

/** The editable details: business name, phone, location and currency. */
function DetailsForm({
  company,
  canEdit,
  onNotice,
}: {
  company: CompanyProfile
  canEdit: boolean
  onNotice: (n: Notice) => void
}) {
  const { update } = useCompanyProfileMutations()
  const [values, setValues] = useState<Values>(() => toValues(company))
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

  /** Checks, then saves; the form then shows what the server saved. */
  const save = () => {
    const found = check(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    update.mutate(trimmed(values), {
      onSuccess: (next) => {
        setValues(toValues(next))
        onNotice({ color: 'green', text: 'The company profile was saved.' })
      },
      onError: (err) => onNotice({ color: 'red', text: err instanceof Error ? err.message : 'Could not save the profile.' }),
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
          <div className="text-xs text-gray-500">{dirty ? 'You have unsaved changes' : 'All changes saved'}</div>
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <TextInput label="Business name" placeholder="Finsys Tech Solutions Ltd" {...field('companyBusinessName')} />
            {/* shown here already; changing it is switched on once the backend can save it */}
            <TextInput
              label="Company email"
              description="Changing the email is coming soon"
              size="sm"
              leftSection={<AppIcon name="mail" />}
              value={company.companyEmail}
              disabled
            />
            {/* also shown already; the backend developer is confirming the certificate and approval rules first */}
            <Select
              label="Business type"
              description="Changing the business type is coming soon"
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
          <Button size="xs" disabled={!dirty} loading={update.isPending} leftSection={<AppIcon name="check" />} onClick={save}>
            Save changes
          </Button>
        </div>
      )}
    </div>
  )
}

// #endregion

// #region Delete account

/** The "danger zone": deleting the whole company account, confirmed by typing the company's name. */
function DeleteAccountCard({ companyName }: { companyName: string }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const matches = typed.trim() === companyName.trim()

  return (
    <div className="rounded-md border border-red-200 bg-white p-5 shadow-card">
      <Text size="sm" fw={600} c="red.7" mb={6}>
        Delete company account
      </Text>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Text size="xs" c="dimmed" className="max-w-xl">
          Permanently removes the company, its users and all its records. This cannot be undone.
        </Text>
        <Button
          size="xs"
          color="red"
          variant="light"
          leftSection={<AppIcon name="trash-2" size={14} />}
          onClick={() => {
            setTyped('')
            setOpen(true)
          }}
        >
          Delete account
        </Button>
      </div>

      <Modal opened={open} onClose={() => setOpen(false)} title="Delete company account?" centered size="sm">
        <div className="space-y-3">
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="xs">
              This permanently removes <b>{companyName}</b>, every user and every record. Nobody will be able to sign in
              to it again.
            </Text>
          </Alert>
          <TextInput
            label={`Type "${companyName}" to confirm`}
            size="sm"
            value={typed}
            onChange={(e) => setTyped(e.currentTarget.value)}
            data-autofocus
          />
          <Text size="xs" c="dimmed">
            Deleting an account is not available yet; it will be switched on once the backend supports it.
          </Text>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="default" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            {/* stays off until the backend has a delete endpoint, even when the name matches */}
            <Button color="red" disabled title={matches ? 'Coming soon' : undefined}>
              Delete permanently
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

/** One upload: what is on file now, and a button to upload a new one (replaces the old). */
function UploadRow({
  kind,
  title,
  path,
  canEdit,
  onNotice,
}: {
  kind: keyof typeof UPLOADS
  title: string
  path?: string | null
  canEdit: boolean
  onNotice: (n: Notice) => void
}) {
  const { upload } = useCompanyProfileMutations()
  const input = useRef<HTMLInputElement>(null)
  const rule = UPLOADS[kind]
  const busy = upload.isPending

  /** Checks the chosen file, then uploads it. */
  const choose = (file?: File) => {
    if (!file) return
    const problem = fileProblem(kind, file)
    if (problem) {
      onNotice({ color: 'red', text: `${title}: ${problem}.` })
      return
    }
    upload.mutate(
      { kind, file },
      {
        onSuccess: () => onNotice({ color: 'green', text: `${title} uploaded (${file.name}).` }),
        onError: (err) =>
          onNotice({ color: 'red', text: `${title}: ${err instanceof Error ? err.message : 'the upload failed.'}` }),
      },
    )
  }

  return (
    <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500">
        <AppIcon name={kind === 'logo' ? 'building-2' : 'file-check'} size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-gray-800">{title}</div>
        <div className="truncate text-xs text-gray-500">
          {path ? (
            <span className="text-green-600">On file · {fileName(path)}</span>
          ) : (
            `Not uploaded · ${rule.label}, up to ${rule.maxMb} MB`
          )}
        </div>
      </div>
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
