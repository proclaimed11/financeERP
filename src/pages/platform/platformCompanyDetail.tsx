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
 *   4. {@link Field}: one label + value in the profile card
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Group, Menu, Modal, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { useAuth } from '../../auth/authContext'
import { usePlatformCompany, usePlatformCompanyUsers, useSetCompanyStatus, useSetUserActive } from '../../api/platform'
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

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'
const CRUMBS = [{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Companies', to: '/platform/companies' }]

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
  const [notice, setNotice] = useState<string | null>(null)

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
  const actionError = setStatus.error ?? setUserActive.error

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
          }
        : null

  /** Runs the confirmed change; errors stay visible above the page. */
  const confirm = async () => {
    if (!dialog) return
    try {
      await dialog.run()
      setNotice(dialog.done)
    } catch {
      // shown through actionError
    }
    setPending(null)
  }

  const columns: CustomTableColumn<UserResponse>[] = [
    {
      accessor: 'firstName',
      header: 'Name',
      render: (u) => (
        <div>
          <Text size="sm" fw={500}>
            {fullName(u) || u.email}
          </Text>
          <Text size="xs" c="dimmed">
            {u.email}
          </Text>
        </div>
      ),
      exportValue: (u) => fullName(u),
    },
    { accessor: 'companyPosition', header: 'Position' },
    { accessor: 'roleName', header: 'Role' },
    {
      accessor: 'active',
      header: 'Status',
      render: (u) => (
        <Group gap={4}>
          <Badge variant="light" radius="sm" size="sm" color={u.active ? 'green' : 'gray'}>
            {u.active ? 'Active' : 'Inactive'}
          </Badge>
          {!u.verified && (
            <Badge variant="light" radius="sm" size="sm" color="yellow">
              Invited
            </Badge>
          )}
        </Group>
      ),
      exportValue: (u) => (u.active ? 'Active' : 'Inactive'),
    },
    {
      accessor: 'id',
      header: '',
      sortable: false,
      align: 'right',
      width: 60,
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
        {notice && (
          <Alert color="green" variant="light" withCloseButton onClose={() => setNotice(null)} icon={<AppIcon name="circle-check" />}>
            <Text size="sm">{notice}</Text>
          </Alert>
        )}
        {actionError && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{actionError.message}</Text>
          </Alert>
        )}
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

      <ApprovalDialog choice={choice} onClose={() => setChoice(null)} onDone={setNotice} />
    </DashboardLayout>
  )
}

// #endregion
