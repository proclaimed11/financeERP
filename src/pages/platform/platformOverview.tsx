import { useNavigate } from 'react-router-dom'
import { Badge, Button, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { StatWidget } from '../../components/statsWidgets'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { STATUS_COLOR, STATUS_LABEL, formatDate, usePlatformData, type PlatformCompany } from './platformData'

// the platform owner's home: every company at a glance (UI only, sample data from platformData.ts)

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

export function PlatformOverviewPage() {
  const navigate = useNavigate()
  const { companies, users } = usePlatformData()

  const count = (status: PlatformCompany['registrationStatus']) =>
    companies.filter((c) => c.registrationStatus === status).length
  const usersOf = (id: string) => users.filter((u) => u.companyId === id).length

  const stats = [
    { label: 'Total Companies', value: companies.length, icon: 'building-2', color: '#45bdfc' },
    { label: 'Active', value: count('ACTIVE'), icon: 'circle-check', color: 'var(--app-brand)' },
    { label: 'Suspended', value: count('SUSPENDED'), icon: 'circle-x', color: '#ef4444' },
    { label: 'Total Users', value: users.length, icon: 'users', color: '#8e44ad', hint: `${users.filter((u) => u.active).length} active` },
  ]

  const recent = [...companies].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const attention = companies.filter((c) => c.registrationStatus !== 'ACTIVE')

  const columns: CustomTableColumn<PlatformCompany>[] = [
    { accessor: 'companyBusinessName', header: 'Company', render: (c) => <Text size="sm" fw={500}>{c.companyBusinessName}</Text> },
    { accessor: 'region', header: 'Region' },
    { accessor: 'id', header: 'Users', align: 'right', render: (c) => usersOf(c.id) },
    {
      accessor: 'registrationStatus',
      header: 'Status',
      render: (c) => (
        <Badge variant="light" radius="sm" size="sm" color={STATUS_COLOR[c.registrationStatus]}>
          {STATUS_LABEL[c.registrationStatus]}
        </Badge>
      ),
    },
    { accessor: 'createdAt', header: 'Registered', render: (c) => formatDate(c.createdAt) },
  ]

  return (
    <DashboardLayout
      title="Platform Overview"
      subtitle="Every company using Finance ERP"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Overview' }]}
      actions={
        <Button size="xs" leftSection={<AppIcon name="building-2" />} onClick={() => navigate('/platform/companies')}>
          All companies
        </Button>
      }
    >
      <div className="space-y-4">
        {/* row 1: key numbers */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((s) => (
            <StatWidget key={s.label} {...s} />
          ))}
        </div>

        {/* row 2: newest companies, and the ones that need a look */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className={`${CARD} p-4 xl:col-span-2`}>
            <div className="mb-3 flex items-center justify-between">
              <Text fw={600} size="sm">
                Recent registrations
              </Text>
              <Button size="compact-xs" variant="subtle" onClick={() => navigate('/platform/companies')}>
                View all
              </Button>
            </div>
            <CustomTable<PlatformCompany>
              size="sm"
              data={recent}
              columns={columns}
              defaultSort={null}
              pagination={false}
              onRowClick={(c) => navigate(`/platform/companies/${c.id}`)}
            />
          </div>

          <div className={`${CARD} p-4`}>
            <Text fw={600} size="sm" mb="sm">
              Needs attention
            </Text>
            {attention.length === 0 ? (
              <Text size="xs" c="dimmed">
                Every company is active.
              </Text>
            ) : (
              <div className="divide-y divide-gray-100">
                {attention.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => navigate(`/platform/companies/${c.id}`)}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-gray-50"
                  >
                    <div className="min-w-0">
                      <Text size="sm" fw={500} truncate>
                        {c.companyBusinessName}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {c.registrationStatus === 'SUSPENDED' ? 'Suspended, users cannot sign in' : 'Email not verified yet'}
                      </Text>
                    </div>
                    <Badge variant="light" radius="sm" size="sm" color={STATUS_COLOR[c.registrationStatus]}>
                      {STATUS_LABEL[c.registrationStatus]}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}
