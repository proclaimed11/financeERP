/**
 * ==========================================================================================
 *  PLATFORM OVERVIEW PAGE: the platform admin's home, every company at a glance
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformOverviewPage}: loads all companies from the server (usePlatformCompanies)
 *   2. the four number tiles count them (total, pending approval, approved, disabled)
 *   3. "Recent registrations" lists the newest five; "Needs attention" lists the ones
 *      waiting for approval or switched off, each opening its detail page
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useNavigate } from 'react-router-dom'
import { Alert, Badge, Button, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { StatWidget } from '../../components/statsWidgets'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { usePlatformCompanies } from '../../api/platform'
import type { CompanyProfile } from '../../api/companies'
import { APPROVAL_COLOR, APPROVAL_LABEL, BUSINESS_TYPE_LABEL, formatDate, labelOf } from './platformData'

// #region Page

const CARD = 'rounded-md bg-white shadow-card'

/** The overview. */
export function PlatformOverviewPage() {
  const navigate = useNavigate()
  const { data: companies = [], isLoading, error } = usePlatformCompanies()

  const pending = companies.filter((c) => c.approvalStatus === 'PENDING_REVIEW')
  const stats = [
    { label: 'Total Companies', value: companies.length, icon: 'building-2', color: '#45bdfc' },
    { label: 'Pending Approval', value: pending.length, icon: 'hourglass', color: '#f59e0b' },
    { label: 'Approved', value: companies.filter((c) => c.approvalStatus === 'APPROVED').length, icon: 'circle-check', color: 'var(--app-brand)' },
    { label: 'Disabled', value: companies.filter((c) => c.companyStatus === 'DISABLED').length, icon: 'circle-x', color: '#ef4444' },
  ]

  const recent = [...companies].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 5)
  const attention = companies.filter((c) => c.approvalStatus === 'PENDING_REVIEW' || c.companyStatus === 'DISABLED')

  const columns: CustomTableColumn<CompanyProfile>[] = [
    { accessor: 'companyBusinessName', header: 'Company', exportValue: (c) => c.companyBusinessName },
    {
      accessor: 'approvalStatus',
      header: 'Approval',
      render: (c) => (
        <Badge variant="light" radius="sm" size="sm" color={APPROVAL_COLOR[c.approvalStatus ?? ''] ?? 'gray'}>
          {labelOf(APPROVAL_LABEL, c.approvalStatus)}
        </Badge>
      ),
      exportValue: (c) => labelOf(APPROVAL_LABEL, c.approvalStatus),
    },
    { accessor: 'businessType', header: 'Type', exportValue: (c) => labelOf(BUSINESS_TYPE_LABEL, c.businessType) },
    { accessor: 'createdAt', header: 'Registered', exportValue: (c) => formatDate(c.createdAt) },
  ]

  return (
    <DashboardLayout
      title="Platform Dashboard"
      subtitle="Every company using Finance ERP"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Dashboard' }]}
      actions={
        <Button size="xs" leftSection={<AppIcon name="building-2" />} onClick={() => navigate('/platform/companies')}>
          All companies
        </Button>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{error.message}</Text>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((s) => (
            <StatWidget key={s.label} {...s} />
          ))}
        </div>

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
            <CustomTable<CompanyProfile>
              size="sm"
              data={recent}
              columns={columns}
              loading={isLoading}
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
                {isLoading ? 'Loading…' : 'Nothing is waiting. Every company is approved and switched on.'}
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
                        {c.companyStatus === 'DISABLED' ? 'Disabled, users cannot sign in' : 'Waiting for your approval'}
                      </Text>
                    </div>
                    <Badge variant="light" radius="sm" size="sm" color={c.companyStatus === 'DISABLED' ? 'gray' : 'yellow'}>
                      {c.companyStatus === 'DISABLED' ? 'Disabled' : 'Pending'}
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

// #endregion
