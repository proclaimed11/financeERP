/**
 * ==========================================================================================
 *  PLATFORM COMPANIES PAGE: every registered business, and approving or rejecting new ones
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformCompaniesPage}: loads all companies from the server (usePlatformCompanies)
 *   2. {@link TABS}: filters them (pending approval, approved, rejected, disabled); the table's "Type" filter
 *      ({@link TYPE_FILTER}) narrows them to Companies or Individuals
 *   3. Row menu "Approve" / "Reject" opens {@link ApprovalDialog}, which sends the decision
 *      (useSetApproval); an approved company can sign in, a rejected one cannot; a toast says what happened
 *      ({@link notifySuccess} / {@link notifyInfo})
 *   4. Clicking a row opens the company's detail page
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ActionIcon, Alert, Badge, Button, Group, Menu, Modal, Text, Textarea } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { notifyInfo, notifySuccess } from '../../utils/notify'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTabs } from '../../components/customTabs'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { usePlatformCompanies, useSetApproval } from '../../api/platform'
import type { CompanyProfile } from '../../api/companies'
import {
  APPROVAL_COLOR,
  APPROVAL_LABEL,
  BUSINESS_TYPE_LABEL,
  COMPANY_STATUS_COLOR,
  COMPANY_STATUS_LABEL,
  formatDate,
  labelOf,
} from './platformData'

// #region Tabs

const CARD = 'rounded-md bg-white shadow-card'
/** The longest rejection reason the server accepts. */
const REASON_MAX = 500

/** The filter tabs: which companies each one shows. */
const TABS = [
  { value: 'all', label: 'All', test: () => true, empty: 'No companies yet' },
  { value: 'pending', label: 'Pending approval', test: (c: CompanyProfile) => c.approvalStatus === 'PENDING_REVIEW', empty: 'No companies waiting for approval' },
  { value: 'approved', label: 'Approved', test: (c: CompanyProfile) => c.approvalStatus === 'APPROVED', empty: 'No approved companies' },
  { value: 'rejected', label: 'Rejected', test: (c: CompanyProfile) => c.approvalStatus === 'REJECTED', empty: 'No rejected companies' },
  { value: 'disabled', label: 'Disabled', test: (c: CompanyProfile) => c.companyStatus === 'DISABLED', empty: 'No disabled companies' },
] as const
type TabKey = (typeof TABS)[number]['value']

/** The table's "Type" filter choices: Company or Individual. */
const TYPE_FILTER = Object.entries(BUSINESS_TYPE_LABEL).map(([value, label]) => ({ value, label }))

// #endregion

// #region Approve / reject dialog (also used by the company detail page)

/** What the dialog is deciding: approve or reject this company. */
export type ApprovalChoice = { company: CompanyProfile; status: 'APPROVED' | 'REJECTED' }

/** Confirms an approval or rejection (with an optional reason) and sends it to the server. */
export function ApprovalDialog({
  choice,
  onClose,
}: {
  choice: ApprovalChoice | null
  onClose: () => void
}) {
  const setApproval = useSetApproval()
  const [reason, setReason] = useState('')
  const reject = choice?.status === 'REJECTED'
  const name = choice?.company.companyBusinessName ?? ''

  /** Closes and resets the dialog. */
  const close = () => {
    setReason('')
    setApproval.reset()
    onClose()
  }

  /** Sends the decision. */
  const confirm = async () => {
    if (!choice) return
    try {
      await setApproval.mutateAsync({ id: choice.company.id, status: choice.status, reason: reason.trim() || undefined })
      if (reject) notifyInfo(`${name} was rejected. Its users cannot sign in.`, 'Company rejected')
      else notifySuccess(`${name} is approved. Its users can now sign in.`, 'Company approved')
      close()
    } catch {
      // the error is shown in the dialog
    }
  }

  return (
    <Modal opened={!!choice} onClose={close} title={reject ? 'Reject company' : 'Approve company'} centered size="sm">
      <Text size="sm">
        {reject
          ? `${name} will be rejected and its users will not be able to sign in.`
          : `${name} will be approved and its users can sign in straight away.`}
      </Text>
      {reject && (
        <Textarea
          mt="md"
          label="Reason (optional)"
          description="Saved with the decision"
          autosize
          minRows={2}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.currentTarget.value)}
        />
      )}
      {setApproval.error && (
        <Alert mt="md" color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
          <Text size="sm">{setApproval.error.message}</Text>
        </Alert>
      )}
      <Group justify="flex-end" mt="lg" gap="xs">
        <Button size="xs" variant="default" onClick={close} disabled={setApproval.isPending}>
          Cancel
        </Button>
        <Button size="xs" color={reject ? 'red' : undefined} loading={setApproval.isPending} onClick={confirm}>
          {reject ? 'Reject' : 'Approve'}
        </Button>
      </Group>
    </Modal>
  )
}

// #endregion

// #region Page

/** The companies list. */
export function PlatformCompaniesPage() {
  const navigate = useNavigate()
  const { data = [], isLoading, error } = usePlatformCompanies()
  const [tab, setTab] = useState<TabKey>('all')
  const [choice, setChoice] = useState<ApprovalChoice | null>(null)

  const current = TABS.find((t) => t.value === tab) ?? TABS[0]
  const shown = data.filter(current.test)

  const columns: CustomTableColumn<CompanyProfile>[] = [
    // one value per cell (tables.md): the company number and name each have their own column, number first
    { accessor: 'companyId', header: 'Company No.', exportValue: (c) => c.companyId },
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
    {
      accessor: 'companyStatus',
      header: 'Status',
      render: (c) => (
        <Badge variant="light" radius="sm" size="sm" color={COMPANY_STATUS_COLOR[c.companyStatus ?? ''] ?? 'gray'}>
          {labelOf(COMPANY_STATUS_LABEL, c.companyStatus)}
        </Badge>
      ),
      exportValue: (c) => labelOf(COMPANY_STATUS_LABEL, c.companyStatus),
    },
    { accessor: 'businessType', header: 'Type', exportValue: (c) => labelOf(BUSINESS_TYPE_LABEL, c.businessType) },
    { accessor: 'companyEmail', header: 'Email', exportValue: (c) => c.companyEmail || '—' },
    { accessor: 'tinNumber', header: 'TIN', exportValue: (c) => c.tinNumber || '—' },
    { accessor: 'createdAt', header: 'Registered', exportValue: (c) => formatDate(c.createdAt) },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (c) => (
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray" aria-label="Company actions" onClick={(e) => e.stopPropagation()}>
              <AppIcon name="ellipsis-vertical" />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
            <Menu.Item
              disabled={c.approvalStatus === 'APPROVED'}
              leftSection={<AppIcon name="circle-check" />}
              onClick={() => setChoice({ company: c, status: 'APPROVED' })}
            >
              Approve
            </Menu.Item>
            <Menu.Item
              disabled={c.approvalStatus === 'REJECTED'}
              color="red"
              leftSection={<AppIcon name="circle-x" />}
              onClick={() => setChoice({ company: c, status: 'REJECTED' })}
            >
              Reject
            </Menu.Item>
            <Menu.Item leftSection={<AppIcon name="building-2" />} onClick={() => navigate(`/platform/companies/${c.id}`)}>
              Open details
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      ),
      exportValue: () => '',
    },
  ]

  return (
    <DashboardLayout
      title="Companies"
      subtitle="Every business registered on the platform"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Companies' }]}
    >
      <div className="space-y-4">
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{error.message}</Text>
          </Alert>
        )}

        <div className={`${CARD} p-4`}>
          <div className="mb-3">
            <CustomTabs
              ariaLabel="Company filters"
              className="w-fit p-0"
              value={tab}
              onChange={(v) => setTab(v as TabKey)}
              tabs={TABS.map((t) => ({ value: t.value, label: `${t.label} (${data.filter(t.test).length})` }))}
            />
          </div>

          <CustomTable<CompanyProfile>
            size="md"
            data={shown}
            columns={columns}
            loading={isLoading}
            searchInput
            searchKeys={['companyBusinessName', 'companyId', 'companyEmail', 'tinNumber']}
            defaultSort={{ accessor: 'createdAt', direction: 'desc' }}
            filters={{ businessType: TYPE_FILTER }}
            noRecordText={current.empty}
            noRecordTextFiltered="No companies match these filters"
            onRowClick={(c) => navigate(`/platform/companies/${c.id}`)}
            exportCsv
            exportFileName="companies"
            print
            printTitle="Companies"
          />
        </div>
      </div>

      <ApprovalDialog choice={choice} onClose={() => setChoice(null)} />
    </DashboardLayout>
  )
}

// #endregion
