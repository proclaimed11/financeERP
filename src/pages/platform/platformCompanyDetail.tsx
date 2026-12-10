/**
 * ==========================================================================================
 *  PLATFORM COMPANY DETAIL PAGE: one company's profile, approval, on/off switch and users
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformCompanyDetailPage}: loads the company and its users from the server
 *   2. "Approve" / "Reject" open the shared ApprovalDialog (from platformCompanies.tsx)
 *   3. "Disable" / "Enable company" and each user's "Deactivate" / "Activate" open the
 *      confirm dialog ({@link Pending}), which sends the change (useSetCompanyStatus / useSetUserActive)
 *      and shows a toast with the result ({@link notifySuccess} / {@link notifyInfo} / {@link notifyError})
 *   4. {@link Field}: one label + value in the profile card
 *   5. {@link CompanyFileRow}: the logo (as a picture) and the certificate, each with "View", which opens the
 *      preview window (DocumentViewer: Open in new tab / Download) to check them
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Group, Menu, Modal, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DocumentViewer } from '../../components/documentViewer'
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notify'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { useAuth } from '../../auth/authContext'
import {
  usePlatformCompany,
  usePlatformCompanyFile,
  usePlatformCompanyUsers,
  useSetCompanyStatus,
  useSetUserActive,
} from '../../api/platform'
import type { UserResponse } from '../../api/schemas'
import { ApprovalDialog, type ApprovalChoice } from './platformCompanies'
import {
  APPROVAL_COLOR,
  APPROVAL_LABEL,
  BUSINESS_TYPE_LABEL,
  COMPANY_STATUS_COLOR,
  COMPANY_STATUS_LABEL,
  formatDate,
  fullName,
  labelOf,
} from './platformData'

// #region Pieces

const CARD = 'rounded-md bg-white shadow-card'
const CRUMBS = [{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Companies', to: '/platform/companies' }]

/** The file extension for a downloaded file's type, so the preview and the download get a sensible name. */
const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

/**
 * One of a company's stored files: what it is, a small picture for the logo, and "View", which opens the preview
 * window. Also used in the Change Requests details to check the current certificate.
 */
export function CompanyFileRow({
  companyId,
  companyName,
  kind,
}: {
  companyId: string
  companyName: string
  kind: 'logo' | 'certificate'
}) {
  const { data: blob, isLoading, error } = usePlatformCompanyFile(companyId, kind)
  const [open, setOpen] = useState(false)
  const label = kind === 'logo' ? 'Company logo' : 'Registration certificate'
  // the downloaded file, named after the company, for the preview window
  const file = useMemo(
    () => (blob ? new File([blob], `${companyName} ${kind}.${EXT[blob.type] ?? 'file'}`, { type: blob.type }) : null),
    [blob, companyName, kind],
  )
  // a small picture for the logo
  const thumb = useMemo(() => (kind === 'logo' && file ? URL.createObjectURL(file) : null), [file, kind])
  // the picture's temporary link is freed when the file changes or the row goes away
  useEffect(() => () => {
    if (thumb) URL.revokeObjectURL(thumb)
  }, [thumb])

  return (
    <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-100 text-gray-500">
        {thumb ? (
          <img src={thumb} alt={label} className="h-full w-full object-contain" />
        ) : (
          <AppIcon name={kind === 'logo' ? 'building-2' : 'file-check'} size={17} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-gray-800">{label}</div>
        <div className="text-xs text-gray-500">
          {isLoading ? 'Loading…' : error ? 'Could not be loaded' : file ? 'On file' : 'Not uploaded'}
        </div>
      </div>
      <Button size="xs" variant="default" disabled={!file} loading={isLoading} onClick={() => setOpen(true)}>
        View
      </Button>
      <DocumentViewer
        document={open && file ? { title: `${label} · ${companyName}`, fileName: file.name, file } : null}
        onClose={() => setOpen(false)}
      />
    </div>
  )
}

/** What the confirm dialog is about to do. */
type Pending = { kind: 'company'; enable: boolean } | { kind: 'user'; user: UserResponse }

/** One label + value. */
function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm" fw={500} className="break-words">
        {value || '—'}
      </Text>
    </div>
  )
}

// #endregion

// #region Page

/** One company. */
export function PlatformCompanyDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { user: me } = useAuth()
  const { data: company, isLoading, error } = usePlatformCompany(id)
  const { data: people = [], isLoading: usersLoading } = usePlatformCompanyUsers(id)
  const setStatus = useSetCompanyStatus()
  const setUserActive = useSetUserActive(id)
  const [pending, setPending] = useState<Pending | null>(null)
  const [choice, setChoice] = useState<ApprovalChoice | null>(null)

  if (!company) {
    return (
      <DashboardLayout title={isLoading ? 'Loading…' : 'Company not found'} breadcrumbs={CRUMBS}>
        <div className={`${CARD} p-6 text-center`}>
          <Text size="sm" c="dimmed">
            {isLoading ? 'Loading the company…' : (error?.message ?? 'This company does not exist.')}
          </Text>
          {!isLoading && (
            <Button size="xs" mt="md" onClick={() => navigate('/platform/companies')}>
              Back to companies
            </Button>
          )}
        </div>
      </DashboardLayout>
    )
  }

  const disabled = company.companyStatus === 'DISABLED'
  const busy = setStatus.isPending || setUserActive.isPending

  // the dialog's wording, and what happens on confirm
  const dialog =
    pending?.kind === 'company'
      ? {
          title: pending.enable ? 'Enable company' : 'Disable company',
          body: pending.enable
            ? `${company.companyBusinessName} will be switched on again and its users can sign in.`
            : `${company.companyBusinessName} will be switched off and all its users signed out. Nobody there can sign in until you enable it again.`,
          color: pending.enable ? undefined : 'red',
          confirm: pending.enable ? 'Enable' : 'Disable',
          run: () => setStatus.mutateAsync({ id: company.id, status: pending.enable ? 'ACTIVE' : 'DISABLED' }),
          done: `${company.companyBusinessName} is now ${pending.enable ? 'enabled' : 'disabled'}.`,
          doneTitle: pending.enable ? 'Company enabled' : 'Company disabled',
        }
      : pending?.kind === 'user'
        ? {
            title: pending.user.active ? 'Deactivate user' : 'Activate user',
            body: pending.user.active
              ? `${fullName(pending.user)} will be signed out and cannot sign in until activated again.`
              : `${fullName(pending.user)} will be able to sign in again.`,
            color: pending.user.active ? 'red' : undefined,
            confirm: pending.user.active ? 'Deactivate' : 'Activate',
            run: () => setUserActive.mutateAsync({ userId: pending.user.id, active: !pending.user.active }),
            done: `${fullName(pending.user)} is now ${pending.user.active ? 'inactive' : 'active'}.`,
            doneTitle: pending.user.active ? 'User deactivated' : 'User activated',
          }
        : null

  /** Runs the confirmed change, then a toast: blue for switching off, green for switching on, red on failure. */
  const confirm = async () => {
    if (!dialog) return
    try {
      await dialog.run()
      if (dialog.color === 'red') notifyInfo(dialog.done, dialog.doneTitle)
      else notifySuccess(dialog.done, dialog.doneTitle)
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'The change could not be saved.')
    }
    setPending(null)
  }

  const columns: CustomTableColumn<UserResponse>[] = [
    // one value per cell (tables.md): name, email, status and invitation each have their own column
    { accessor: 'firstName', header: 'Name', exportValue: (u) => fullName(u) || '—' },
    { accessor: 'email', header: 'Email', exportValue: (u) => u.email },
    {
      accessor: 'active',
      header: 'Status',
      render: (u) => (
        <Badge variant="light" radius="sm" size="sm" color={u.active ? 'green' : 'gray'}>
          {u.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
      exportValue: (u) => (u.active ? 'Active' : 'Inactive'),
    },
    {
      accessor: 'verified',
      header: 'Invitation',
      render: (u) => (
        <Badge variant={u.verified ? 'light' : 'outline'} radius="sm" size="sm" color={u.verified ? 'gray' : 'orange'}>
          {u.verified ? 'Accepted' : 'Pending'}
        </Badge>
      ),
      exportValue: (u) => (u.verified ? 'Accepted' : 'Pending'),
    },
    { accessor: 'roleName', header: 'Role', exportValue: (u) => u.roleName || '—' },
    { accessor: 'companyPosition', header: 'Position', exportValue: (u) => u.companyPosition || '—' },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (u) => {
        const isMe = !!me && u.email.toLowerCase() === me.email.toLowerCase()
        return (
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label="User actions" onClick={(e) => e.stopPropagation()}>
                <AppIcon name="ellipsis-vertical" />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
              <Menu.Item
                disabled={isMe}
                leftSection={<AppIcon name={u.active ? 'user-round-x' : 'circle-check'} />}
                color={u.active ? 'red' : undefined}
                onClick={() => setPending({ kind: 'user', user: u })}
              >
                {u.active ? 'Deactivate' : 'Activate'}
              </Menu.Item>
              {isMe && (
                <Text size="xs" c="dimmed" px="sm" py={4}>
                  You cannot deactivate yourself.
                </Text>
              )}
            </Menu.Dropdown>
          </Menu>
        )
      },
      exportValue: () => '',
    },
  ]

  return (
    <DashboardLayout
      title={company.companyBusinessName}
      subtitle={company.companyId}
      breadcrumbs={[...CRUMBS, { label: company.companyBusinessName }]}
      actions={
        <Group gap="xs">
          {company.approvalStatus !== 'APPROVED' && (
            <Button size="xs" leftSection={<AppIcon name="circle-check" />} onClick={() => setChoice({ company, status: 'APPROVED' })}>
              Approve
            </Button>
          )}
          {company.approvalStatus !== 'REJECTED' && (
            <Button size="xs" color="red" variant="light" leftSection={<AppIcon name="circle-x" />} onClick={() => setChoice({ company, status: 'REJECTED' })}>
              Reject
            </Button>
          )}
          <Button size="xs" variant="default" onClick={() => setPending({ kind: 'company', enable: disabled })}>
            {disabled ? 'Enable company' : 'Disable company'}
          </Button>
        </Group>
      }
    >
      <div className="space-y-4">
        {company.approvalStatus === 'PENDING_REVIEW' && (
          <Alert color="yellow" variant="light" icon={<AppIcon name="hourglass" />}>
            <Text size="sm">This company is waiting for approval. Its users cannot sign in until you approve it.</Text>
          </Alert>
        )}
        {company.approvalStatus === 'REJECTED' && (
          <Alert color="red" variant="light" icon={<AppIcon name="circle-x" />}>
            <Text size="sm">Rejected{company.approvalRejectionReason ? `: ${company.approvalRejectionReason}` : '.'} Its users cannot sign in.</Text>
          </Alert>
        )}
        {disabled && (
          <Alert color="gray" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">This company is disabled. None of its users can sign in.</Text>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className={`${CARD} p-4`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <Text fw={600} size="sm">
                Company profile
              </Text>
              <Group gap={4}>
                <Badge variant="light" radius="sm" size="sm" color={APPROVAL_COLOR[company.approvalStatus ?? ''] ?? 'gray'}>
                  {labelOf(APPROVAL_LABEL, company.approvalStatus)}
                </Badge>
                <Badge variant="light" radius="sm" size="sm" color={COMPANY_STATUS_COLOR[company.companyStatus ?? ''] ?? 'gray'}>
                  {labelOf(COMPANY_STATUS_LABEL, company.companyStatus)}
                </Badge>
              </Group>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Business name" value={company.companyBusinessName} />
              <Field label="Company ID" value={company.companyId} />
              <Field label="Type" value={labelOf(BUSINESS_TYPE_LABEL, company.businessType)} />
              <Field label="Certificate" value={company.registrationCertificatePath ? 'Uploaded' : 'None'} />
              <Field label="Email" value={company.companyEmail} />
              <Field label="Phone" value={company.companyPhoneNumber} />
              <Field label="TIN number" value={company.tinNumber} />
              <Field label="Currency" value={company.companyCurrency} />
              <Field label="Country" value={company.country} />
              <Field label="Region" value={company.region} />
              <Field label="District" value={company.district} />
              <Field label="Registered" value={formatDate(company.createdAt)} />
              <Field label="Email verified" value={formatDate(company.emailVerifiedAt)} />
            </div>
            {/* the files the company uploaded, to check them */}
            <Text fw={600} size="sm" mt="lg" mb="xs">
              Documents
            </Text>
            <div className="space-y-2">
              <CompanyFileRow companyId={company.id} companyName={company.companyBusinessName} kind="logo" />
              {company.businessType !== 'INDIVIDUAL' && (
                <CompanyFileRow companyId={company.id} companyName={company.companyBusinessName} kind="certificate" />
              )}
            </div>
          </div>

          <div className={`${CARD} p-4 xl:col-span-2`}>
            <Text fw={600} size="sm" mb="sm">
              Users ({people.length})
            </Text>
            <CustomTable<UserResponse>
              size="sm"
              data={people}
              columns={columns}
              loading={usersLoading}
              searchInput
              searchKeys={['firstName', 'lastName', 'email', 'roleName']}
              defaultSort={null}
              noRecordText="This company has no users yet"
            />
          </div>
        </div>
      </div>

      <Modal opened={!!dialog} onClose={() => setPending(null)} title={dialog?.title} centered size="sm">
        {dialog && (
          <>
            <Text size="sm">{dialog.body}</Text>
            <Group justify="flex-end" mt="lg" gap="xs">
              <Button size="xs" variant="default" onClick={() => setPending(null)} disabled={busy}>
                Cancel
              </Button>
              <Button size="xs" color={dialog.color} loading={busy} onClick={confirm}>
                {dialog.confirm}
              </Button>
            </Group>
          </>
        )}
      </Modal>

      <ApprovalDialog choice={choice} onClose={() => setChoice(null)} />
    </DashboardLayout>
  )
}

// #endregion
