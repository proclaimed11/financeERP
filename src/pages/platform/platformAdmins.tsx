/**
 * ==========================================================================================
 *  PLATFORM ADMINS: the people who run the whole platform (sample data until the API says who is an admin)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformAdminsPage}: lists the platform admins from the sample data (usePlatformData)
 *   2. Each row has "Remove" (not on your own row), which asks first and then takes the admin rights away
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Alert, Badge, Button, Group, Modal, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { ME_USER_ID, formatDate, fullName, usePlatformData, type PlatformUser } from './platformData'

// who holds platform (super-admin) rights. New admins are granted from a company's user list.
// UI only, sample data from platformData.ts

// #region Page

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'

/** One table row: the user plus their company's name. */
type Row = PlatformUser & { companyName: string }

/** The Platform Admins page. */
export function PlatformAdminsPage() {
  const { companies, users, setPlatformAdmin } = usePlatformData()
  const [removing, setRemoving] = useState<Row | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const nameOf = (companyId: string) => companies.find((c) => c.id === companyId)?.companyBusinessName ?? '—'
  const rows: Row[] = users.filter((u) => u.platformAdmin).map((u) => ({ ...u, companyName: nameOf(u.companyId) }))

  const columns: CustomTableColumn<Row>[] = [
    // one value per cell (tables.md): the name and email each have their own column
    { accessor: 'firstName', header: 'Name', exportValue: (u) => `${fullName(u)}${u.id === ME_USER_ID ? ' (you)' : ''}` },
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
    { accessor: 'companyName', header: 'Company', exportValue: (u) => u.companyName || '—' },
    { accessor: 'companyPosition', header: 'Position', exportValue: (u) => u.companyPosition || '—' },
    { accessor: 'createdAt', header: 'Added', exportValue: (u) => formatDate(u.createdAt) },
    {
      accessor: 'id',
      header: 'Actions',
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

// #endregion
