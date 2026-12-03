import { useState } from 'react'
import { Alert, Badge, Button, Group, Modal, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { ME_USER_ID, formatDate, fullName, usePlatformData, type PlatformUser } from './platformData'

// who holds platform (super-admin) rights. New admins are granted from a company's user list.
// UI only, sample data from platformData.ts

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

type Row = PlatformUser & { companyName: string }

export function PlatformAdminsPage() {
  const { companies, users, setPlatformAdmin } = usePlatformData()
  const [removing, setRemoving] = useState<Row | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const nameOf = (companyId: string) => companies.find((c) => c.id === companyId)?.companyBusinessName ?? '—'
  const rows: Row[] = users.filter((u) => u.platformAdmin).map((u) => ({ ...u, companyName: nameOf(u.companyId) }))

  const columns: CustomTableColumn<Row>[] = [
    {
      accessor: 'firstName',
      header: 'Name',
      render: (u) => (
        <div>
          <Group gap={6}>
            <Text size="sm" fw={500}>
              {fullName(u)}
            </Text>
            {u.id === ME_USER_ID && (
              <Badge variant="light" radius="sm" size="xs">
                You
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
    { accessor: 'companyName', header: 'Company' },
    { accessor: 'companyPosition', header: 'Position' },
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
    { accessor: 'createdAt', header: 'Added', render: (u) => formatDate(u.createdAt), exportValue: (u) => formatDate(u.createdAt) },
    {
      accessor: 'id',
      header: '',
      sortable: false,
      align: 'right',
      render: (u) =>
        u.id === ME_USER_ID ? null : (
          <Button size="compact-xs" variant="subtle" color="red" onClick={() => setRemoving(u)}>
            Remove
          </Button>
        ),
      exportValue: () => '',
    },
  ]

  return (
    <DashboardLayout
      title="Platform Admins"
      subtitle="People who can see and manage every company"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Platform Admins' }]}
    >
      <div className="space-y-4">
        {notice && (
          <Alert color="green" variant="light" withCloseButton onClose={() => setNotice(null)} icon={<AppIcon name="circle-check" />}>
            <Text size="sm">{notice}</Text>
          </Alert>
        )}

        <Alert color="blue" variant="light" icon={<AppIcon name="info" />}>
          <Text size="sm">
            To add a platform admin, open their company under Companies and choose "Make platform admin" on their row.
          </Text>
        </Alert>

        <div className={`${CARD} p-4`}>
          <CustomTable<Row>
            size="md"
            data={rows}
            columns={columns}
            searchInput
            searchKeys={['firstName', 'lastName', 'email', 'companyName']}
            defaultSort={{ accessor: 'createdAt', direction: 'asc' }}
            noRecordText="No platform admins"
            exportCsv
            exportFileName="platform-admins"
          />
        </div>
      </div>

      <Modal opened={!!removing} onClose={() => setRemoving(null)} title="Remove platform admin" centered size="sm">
        {removing && (
          <>
            <Text size="sm">{fullName(removing)} will lose access to the platform area.</Text>
            <Group justify="flex-end" mt="lg" gap="xs">
              <Button size="xs" variant="default" onClick={() => setRemoving(null)}>
                Cancel
              </Button>
              <Button
                size="xs"
                color="red"
                onClick={() => {
                  // later: PATCH /api/v1/platform/users/{id}/platform-admin { platformAdmin: false }
                  setPlatformAdmin(removing.id, false)
                  setNotice(`${fullName(removing)} is no longer a platform admin.`)
                  setRemoving(null)
                }}
              >
                Remove
              </Button>
            </Group>
          </>
        )}
      </Modal>
    </DashboardLayout>
  )
}
