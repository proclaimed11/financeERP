/**
 * ==========================================================================================
 *  APPLICANTS: every applicant registered, with their OTP and KYC state (hidden lending page)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Applicants}: loads the applicants and lists them in one table
 *   2. the key figures sit inside the table card beside the tabs ({@link TableTotals}): red for bad, green for good, amber for pending
 *   3. Clicking a row opens the applicant's profile
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { AppIcon } from '../../../components/appIcon'
import { useState } from 'react'
import { Alert, Badge, Button } from '@mantine/core'
import { DashboardLayout } from '../../../components/layout/dashboardLayout'
import { TableTotals, type TableTotal } from '../../../components/tableTotals'
import { CustomTable, type CustomTableColumn } from '../../../components/customTable/customTable'
import { PageState } from '../../../components/pageState'
import { useNavigate } from 'react-router-dom'
import { usePageAccess } from '../../auth/usePageAccess'
import { useApplicants, useDeleteApplicant } from '../../../api/applicants'
import { STATUS, type Applicant, type ApplicantStatus } from './applicantsData'

// dropdown options for the Status header filter
const statusOptions = (Object.keys(STATUS) as ApplicantStatus[]).map((s) => ({
  value: s,
  label: STATUS[s].label,
}))

// dropdown options for the Type header filter (values are the true/false text of isReturning)
const typeOptions = [
  { value: 'true', label: 'Returning' },
  { value: 'false', label: 'New' },
]

function StatusBadge({ status }: { status: ApplicantStatus }) {
  return (
    <Badge variant="light" color={STATUS[status].color} radius="sm" size="sm">
      {STATUS[status].label}
    </Badge>
  )
}

export function Applicants() {
  const navigate = useNavigate()
  const { canCreate, canDelete } = usePageAccess('applicants', 'applicants')
  const deleteApplicant = useDeleteApplicant()
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // GET /api/applicants
  const { data = [], isLoading, error, refetch } = useApplicants()

  const count = (s: ApplicantStatus) => data.filter((a) => a.status === s).length

  // the key figures beside the tabs (they replace the stat cards); counts the tabs already show are left out
  const totals: TableTotal[] = [
    { label: 'Pending KYC', value: count('PENDING_KYC'), tone: 'pending' },
    { label: 'KYC approved', value: count('KYC_APPROVED'), tone: 'good' },
    { label: 'Rejected', value: count('REJECTED'), tone: 'bad' },
  ]

  const columns: CustomTableColumn<Applicant>[] = [
    {
      accessor: 'name',
      header: 'Applicant',
      render: (a) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-gray-800">{a.name}</div>
          <div className="truncate text-xs text-gray-500">{a.applicantNo}</div>
        </div>
      ),
    },
    {
      accessor: 'phone',
      header: 'Contact',
      render: (a) => (
        <div>
          <div className="text-xs text-gray-800">{a.phone}</div>
          <div className="text-[11px] text-gray-500">{a.email}</div>
        </div>
      ),
    },
    {
      accessor: 'occupation',
      header: 'Occupation',
      render: (a) => (
        <div>
          <div className="text-xs text-gray-800">{a.occupation || '—'}</div>
          <div className="text-[11px] text-gray-500">{a.location}</div>
        </div>
      ),
    },
    {
      accessor: 'status',
      header: 'Status',
      render: (a) => <StatusBadge status={a.status} />,
    },
    {
      accessor: 'isReturning',
      header: 'Type',
      render: (a) => (
        <Badge variant="outline" color={a.isReturning ? 'brand' : 'gray'} radius="sm" size="sm">
          {a.isReturning ? 'Returning' : 'New'}
        </Badge>
      ),
      exportValue: (a) => (a.isReturning ? 'Returning' : 'New'),
    },
    {
      accessor: 'registered',
      header: 'Registered',
      type: 'date',
    },
  ]

  return (
    <DashboardLayout
      title="Applicants"
      subtitle="Manage all applicants"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Applicants' }]}
      actions={
        canCreate ? (
          <Button size="xs" leftSection={<AppIcon name="user-round-plus" />} onClick={() => navigate('/applicants/new')}>
            New applicant
          </Button>
        ) : undefined
      }
    >
      <PageState loading={isLoading} error={error?.message ?? null} onRetry={() => void refetch()}>

        {/* the table in a plain card; the key figures sit beside the tabs */}
        <div className="rounded-md bg-white p-4 shadow-card">
          {deleteError && (
            <Alert color="red" variant="light" withCloseButton onClose={() => setDeleteError(null)} mb="sm">
              {deleteError}
            </Alert>
          )}
          <div className="mb-3">
            <TableTotals items={totals} />
          </div>
          <CustomTable<Applicant>
            size="md"
            data={data}
            columns={columns}
            searchInput
            searchPlaceholder="Search applicant"
            searchKeys={['name', 'applicantNo', 'phone']}
            filters={{ status: statusOptions, isReturning: typeOptions, registered: 'date' }}
            selectCheckbox={canDelete}
            confirmModal
            confirmHeading="Delete selected applicants?"
            confirmBody="The selected applicant records will be permanently deleted. This action cannot be undone."
            onDelete={canDelete ? async (rows) => {
              setDeleteError(null)
              const results = await Promise.allSettled(rows.map((r) => deleteApplicant.mutateAsync(r.id)))
              const failures = results.flatMap((result, index) => {
                if (result.status === 'fulfilled') return []
                const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
                return [`${rows[index].name}: ${reason}`]
              })
              if (failures.length > 0) {
                setDeleteError(`Could not delete ${failures.length} applicant(s): ${failures.join('; ')}`)
              }
            } : undefined}
            defaultSort={{ accessor: 'registered', direction: 'desc' }}
            noRecordText="No applicants yet"
            onRowClick={(row) => navigate(`/applicants/${row.id}`)}
            exportCsv
            exportFileName="applicants"
            print
            printTitle="Applicants"
          />
        </div>
      </PageState>
    </DashboardLayout>
  )
}
