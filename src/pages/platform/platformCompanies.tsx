import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Text } from '@mantine/core'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTabs } from '../../components/customTabs'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import {
  STATUS_COLOR,
  STATUS_LABEL,
  formatDate,
  usePlatformData,
  type CompanyStatus,
  type PlatformCompany,
} from './platformData'

// every company on the platform (UI only, sample data from platformData.ts)

const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

type TabKey = 'all' | CompanyStatus
type Row = PlatformCompany & { users: number }

const TAB_EMPTY: Record<TabKey, string> = {
  all: 'No companies yet',
  ACTIVE: 'No active companies',
  SUSPENDED: 'No suspended companies',
  PENDING_VERIFICATION: 'No companies waiting for email verification',
}

export function PlatformCompaniesPage() {
  const navigate = useNavigate()
  const { companies, users } = usePlatformData()
  const [tab, setTab] = useState<TabKey>('all')

  const rows: Row[] = companies.map((c) => ({ ...c, users: users.filter((u) => u.companyId === c.id).length }))
  const shown = tab === 'all' ? rows : rows.filter((r) => r.registrationStatus === tab)
  const countOf = (s: CompanyStatus) => rows.filter((r) => r.registrationStatus === s).length

  const columns: CustomTableColumn<Row>[] = [
    {
      accessor: 'companyBusinessName',
      header: 'Company',
      render: (c) => (
        <div>
          <Text size="sm" fw={500}>
            {c.companyBusinessName}
          </Text>
          <Text size="xs" c="dimmed">
            {c.companyId}
          </Text>
        </div>
      ),
      exportValue: (c) => c.companyBusinessName,
    },
    { accessor: 'companyEmail', header: 'Email' },
    { accessor: 'tinNumber', header: 'TIN' },
    { accessor: 'region', header: 'Region' },
    { accessor: 'users', header: 'Users', type: 'number', align: 'right' },
    {
      accessor: 'registrationStatus',
      header: 'Status',
      render: (c) => (
        <Badge variant="light" radius="sm" size="sm" color={STATUS_COLOR[c.registrationStatus]}>
          {STATUS_LABEL[c.registrationStatus]}
        </Badge>
      ),
      exportValue: (c) => STATUS_LABEL[c.registrationStatus],
    },
    { accessor: 'createdAt', header: 'Registered', render: (c) => formatDate(c.createdAt), exportValue: (c) => formatDate(c.createdAt) },
  ]

  return (
    <DashboardLayout
      title="Companies"
      subtitle="Every business registered on the platform"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Companies' }]}
    >
      <div className={`${CARD} p-4`}>
        <div className="mb-3">
          <CustomTabs
            ariaLabel="Company filters"
            className="w-fit p-0"
            value={tab}
            onChange={(v) => setTab(v as TabKey)}
            tabs={[
              { value: 'all', label: `All (${rows.length})` },
              { value: 'ACTIVE', label: `Active (${countOf('ACTIVE')})` },
              { value: 'SUSPENDED', label: `Suspended (${countOf('SUSPENDED')})` },
              { value: 'PENDING_VERIFICATION', label: `Pending (${countOf('PENDING_VERIFICATION')})` },
            ]}
          />
        </div>

        <CustomTable<Row>
          size="md"
          data={shown}
          columns={columns}
          searchInput
          searchKeys={['companyBusinessName', 'companyId', 'companyEmail', 'tinNumber', 'region']}
          filters={{ region: 'select' }}
          defaultSort={{ accessor: 'createdAt', direction: 'desc' }}
          noRecordText={TAB_EMPTY[tab]}
          onRowClick={(c) => navigate(`/platform/companies/${c.id}`)}
          exportCsv
          exportFileName="companies"
          print
          printTitle="Companies"
        />
      </div>
    </DashboardLayout>
  )
}
