import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Group, Menu, Modal, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import {
  ME_USER_ID,
  STATUS_COLOR,
  STATUS_LABEL,
  formatDate,
  fullName,
  usePlatformData,
  type CompanyStatus,
  type PlatformUser,
} from './platformData'

// one company: its profile, its users, and the platform owner's switches (UI only, sample data)

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

// what the confirm dialog is about to do
type Pending =
  | { kind: 'company'; status: CompanyStatus }
  | { kind: 'active'; user: PlatformUser }
  | { kind: 'admin'; user: PlatformUser }

function Field({ label, value }: { label: string; value: string }) {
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

export function PlatformCompanyDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { companies, users, setCompanyStatus, setUserActive, setPlatformAdmin } = usePlatformData()
  const [pending, setPending] = useState<Pending | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const company = companies.find((c) => c.id === id)
  const people = users.filter((u) => u.companyId === id)

  if (!company) {
    return (
      <DashboardLayout title="Company not found" breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Companies', to: '/platform/companies' }]}>
        <div className={`${CARD} p-6 text-center`}>
          <Text size="sm" c="dimmed">
            This company does not exist.
          </Text>
          <Button size="xs" mt="md" onClick={() => navigate('/platform/companies')}>
            Back to companies
          </Button>
        </div>
      </DashboardLayout>
    )
  }

  const suspended = company.registrationStatus === 'SUSPENDED'

  // the dialog's wording for each action, and what happens on confirm
  const dialog = pending && {
    company: () => {
      const p = pending as Extract<Pending, { kind: 'company' }>
      const suspend = p.status === 'SUSPENDED'
      return {
        title: suspend ? 'Suspend company' : 'Activate company',
        body: suspend
          ? `${company.companyBusinessName} will be suspended and all ${people.length} of its users signed out. Nobody there can sign in until you activate it again.`
          : `${company.companyBusinessName} will be active again and its users can sign in.`,
        color: suspend ? 'red' : undefined,
        confirm: suspend ? 'Suspend' : 'Activate',
        run: () => setCompanyStatus(company.id, p.status),
        done: `${company.companyBusinessName} is now ${STATUS_LABEL[p.status].toLowerCase()}.`,
      }
    },
    active: () => {
      const u = (pending as Extract<Pending, { kind: 'active' }>).user
      return {
        title: u.active ? 'Deactivate user' : 'Activate user',
        body: u.active
          ? `${fullName(u)} will be signed out and cannot sign in until activated again.`
          : `${fullName(u)} will be able to sign in again.`,
        color: u.active ? 'red' : undefined,
        confirm: u.active ? 'Deactivate' : 'Activate',
        run: () => setUserActive(u.id, !u.active),
        done: `${fullName(u)} is now ${u.active ? 'inactive' : 'active'}.`,
      }
    },
    admin: () => {
      const u = (pending as Extract<Pending, { kind: 'admin' }>).user
      return {
        title: u.platformAdmin ? 'Remove platform admin' : 'Make platform admin',
        body: u.platformAdmin
          ? `${fullName(u)} will lose access to the platform area.`
          : `${fullName(u)} will see and manage every company on the platform. Only give this to people you fully trust.`,
        color: u.platformAdmin ? 'red' : undefined,
        confirm: u.platformAdmin ? 'Remove' : 'Make platform admin',
        run: () => setPlatformAdmin(u.id, !u.platformAdmin),
        done: `${fullName(u)} ${u.platformAdmin ? 'is no longer' : 'is now'} a platform admin.`,
      }
    },
  }[pending.kind]()

  const columns: CustomTableColumn<PlatformUser>[] = [
    {
      accessor: 'firstName',
      header: 'Name',
      render: (u) => (
        <div>
          <Group gap={6}>
            <Text size="sm" fw={500}>
              {fullName(u)}
            </Text>
            {u.platformAdmin && (
              <Badge variant="light" color="violet" radius="sm" size="xs">
                Platform admin
              </Badge>
            )}
          </Group>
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
        const me = u.id === ME_USER_ID
        return (
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label="User actions" onClick={(e) => e.stopPropagation()}>
                <AppIcon name="ellipsis-vertical" />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
              <Menu.Item
                disabled={me}
                leftSection={<AppIcon name={u.active ? 'user-round-x' : 'circle-check'} />}
                color={u.active ? 'red' : undefined}
                onClick={() => setPending({ kind: 'active', user: u })}
              >
                {u.active ? 'Deactivate' : 'Activate'}
              </Menu.Item>
              <Menu.Item
                disabled={me}
                leftSection={<AppIcon name="shield" />}
                onClick={() => setPending({ kind: 'admin', user: u })}
              >
                {u.platformAdmin ? 'Remove platform admin' : 'Make platform admin'}
              </Menu.Item>
              {me && (
                <Text size="xs" c="dimmed" px="sm" py={4}>
                  You cannot change your own account here.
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
      breadcrumbs={[
        { label: 'Home', to: '/' },
        { label: 'Platform' },
        { label: 'Companies', to: '/platform/companies' },
        { label: company.companyBusinessName },
      ]}
      actions={
        suspended ? (
          <Button size="xs" leftSection={<AppIcon name="circle-check" />} onClick={() => setPending({ kind: 'company', status: 'ACTIVE' })}>
            Activate company
          </Button>
        ) : (
          <Button
            size="xs"
            color="red"
            variant="light"
            leftSection={<AppIcon name="circle-x" />}
            onClick={() => setPending({ kind: 'company', status: 'SUSPENDED' })}
          >
            Suspend company
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {notice && (
          <Alert color="green" variant="light" withCloseButton onClose={() => setNotice(null)} icon={<AppIcon name="circle-check" />}>
            <Text size="sm">{notice}</Text>
          </Alert>
        )}

        {suspended && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">This company is suspended. None of its users can sign in.</Text>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* profile */}
          <div className={`${CARD} p-4`}>
            <div className="mb-4 flex items-center justify-between">
              <Text fw={600} size="sm">
                Company profile
              </Text>
              <Badge variant="light" radius="sm" size="sm" color={STATUS_COLOR[company.registrationStatus]}>
                {STATUS_LABEL[company.registrationStatus]}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Business name" value={company.companyBusinessName} />
              <Field label="Company ID" value={company.companyId} />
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

          {/* users */}
          <div className={`${CARD} p-4 xl:col-span-2`}>
            <Text fw={600} size="sm" mb="sm">
              Users ({people.length})
            </Text>
            <CustomTable<PlatformUser>
              size="sm"
              data={people}
              columns={columns}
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
              <Button size="xs" variant="default" onClick={() => setPending(null)}>
                Cancel
              </Button>
              <Button
                size="xs"
                color={dialog.color}
                onClick={() => {
                  // later: call the PATCH endpoint here
                  dialog.run()
                  setNotice(dialog.done)
                  setPending(null)
                }}
              >
                {dialog.confirm}
              </Button>
            </Group>
          </>
        )}
      </Modal>
    </DashboardLayout>
  )
}
