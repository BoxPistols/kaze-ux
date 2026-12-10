import AddIcon from '@mui/icons-material/Add'
import SendIcon from '@mui/icons-material/Send'
import { Box, Grid } from '@mui/material'
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { LoadingButton } from '@/components/ui/button/loadingButton'
import { CustomChip } from '@/components/ui/chip'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { ActionMenu } from '@/components/ui/menu'
import { StatCard } from '@/components/ui/stat-card'
import { ResourceTable } from '@/components/ui/table'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import type { GridColDef } from '@mui/x-data-grid'
import type { Invoice, InvoiceStatus } from '~/data/invoices'

import { StatusBadge } from '~/components/StatusBadge'
import { INVOICE_STATUS_META } from '~/components/statusMeta'
import { invoices as initialInvoices } from '~/data/invoices'
import {
  formatCurrency,
  formatCurrencyCompact,
  formatDate,
  formatRelativeDay,
} from '~/utils/format'
import {
  getDaysOverdue,
  getInvoiceStatus,
  summarizeReceivables,
} from '~/utils/receivables'
import { useToday } from '~/utils/useToday'

const statusFilters: { value: InvoiceStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Awaiting payment' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'draft', label: 'Draft' },
  { value: 'cancelled', label: 'Cancelled' },
]

const statusOptions: { value: InvoiceStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
]

const emptyForm = {
  number: '',
  client: '',
  amount: '',
  status: 'draft' as InvoiceStatus,
  issueDate: '',
  dueDate: '',
  project: '',
  description: '',
}

export const InvoicesPage = () => {
  const [invoiceList, setInvoiceList] = useState<Invoice[]>(initialInvoices)
  const [sending, setSending] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Invoice | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null)
  const [form, setForm] = useState(emptyForm)

  // 画面を開いたまま日付をまたいでも、延滞の判定と集計が翌日の基準に切り替わる
  const today = useToday()
  const now = useMemo(() => dayjs(today), [today])

  // 絞り込みも集計も、期日から導いた状態で行う。保存値の pending の
  // ままでも、期日を過ぎた請求は「延滞」として数える
  const filteredInvoices = useMemo(
    () =>
      statusFilter === 'all'
        ? invoiceList
        : invoiceList.filter((i) => getInvoiceStatus(i, now) === statusFilter),
    [statusFilter, invoiceList, now]
  )

  const receivables = useMemo(
    () => summarizeReceivables(invoiceList, now),
    [invoiceList, now]
  )

  const handleRemind = () => {
    setSending('reminders')
    setTimeout(() => {
      setSending(null)
      toast.success(
        `Payment reminders sent for ${receivables.overdueCount} overdue invoices`
      )
    }, 1500)
  }

  const handleSend = (invoice: Invoice) => {
    setSending(invoice.id)
    setTimeout(() => {
      setSending(null)
      toast.success(`Invoice ${invoice.number} sent to ${invoice.client}`)
    }, 1500)
  }

  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const openEdit = (invoice: Invoice) => {
    setEditTarget(invoice)
    setForm({
      number: invoice.number,
      client: invoice.client,
      amount: String(invoice.amount),
      status: invoice.status,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      project: invoice.project,
      description: invoice.description,
    })
    setFormOpen(true)
  }

  const openDelete = (invoice: Invoice) => {
    setDeleteTarget(invoice)
    setDeleteOpen(true)
  }

  const handleSubmit = () => {
    if (!form.number.trim() || !form.client.trim()) {
      toast.error('Invoice number and client are required')
      return
    }

    const amount = Number(form.amount)
    if (isNaN(amount) || amount <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    const number = form.number.trim()
    const client = form.client.trim()

    if (editTarget) {
      setInvoiceList((prev) =>
        prev.map((inv) =>
          inv.id === editTarget.id
            ? { ...inv, ...form, number, client, amount }
            : inv
        )
      )
      toast.success(`Updated invoice: ${number}`)
    } else {
      const newInvoice: Invoice = {
        id: `inv${Date.now()}`,
        ...form,
        number,
        client,
        amount,
      }
      setInvoiceList((prev) => [newInvoice, ...prev])
      toast.success(`Created invoice: ${form.number}`)
    }
    setFormOpen(false)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      setInvoiceList((prev) => prev.filter((inv) => inv.id !== deleteTarget.id))
      toast.success(`Deleted invoice: ${deleteTarget.number}`)
    }
    setDeleteOpen(false)
    setDeleteTarget(null)
  }

  const columns: GridColDef<Invoice>[] = [
    {
      field: 'number',
      headerName: 'Invoice',
      width: 150,
      renderCell: (params) => (
        <Box component='span' sx={{ fontWeight: 700 }}>
          {params.value}
        </Box>
      ),
    },
    {
      field: 'client',
      headerName: 'Client',
      flex: 1,
      minWidth: 200,
      renderCell: (params) => (
        <Box sx={{ lineHeight: 1.35, minWidth: 0 }}>
          <Box>{params.row.client}</Box>
          <Box
            sx={{
              fontSize: 12,
              color: 'text.secondary',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
            {params.row.project}
          </Box>
        </Box>
      ),
    },
    {
      field: 'amount',
      headerName: 'Amount',
      width: 130,
      align: 'right',
      headerAlign: 'right',
      renderCell: (params) => (
        <Box component='span' sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {formatCurrency(params.row.amount)}
        </Box>
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 160,
      valueGetter: (_value, row) => getInvoiceStatus(row, now),
      renderCell: (params) => (
        <StatusBadge
          {...INVOICE_STATUS_META[getInvoiceStatus(params.row, now)]}
        />
      ),
    },
    {
      field: 'dueDate',
      headerName: 'Due',
      width: 160,
      renderCell: (params) => {
        const status = getInvoiceStatus(params.row, now)
        const days = getDaysOverdue(params.row, now)
        return (
          <Box sx={{ lineHeight: 1.35 }}>
            <Box>{formatDate(params.row.dueDate)}</Box>
            {status === 'overdue' && (
              <Box sx={{ fontSize: 12, color: 'error.textContrast' }}>
                {days} {days === 1 ? 'day' : 'days'} overdue
              </Box>
            )}
            {status === 'pending' && (
              <Box sx={{ fontSize: 12, color: 'text.secondary' }}>
                {formatRelativeDay(params.row.dueDate)}
              </Box>
            )}
          </Box>
        )
      },
    },
    {
      field: 'issueDate',
      headerName: 'Issued',
      width: 120,
      valueFormatter: (value: string) => formatDate(value),
    },
    {
      field: 'actions',
      headerName: '',
      width: 60,
      sortable: false,
      filterable: false,
      renderCell: (params) => (
        <ActionMenu
          items={[
            {
              id: 'send',
              label: 'Send',
              onClick: () => handleSend(params.row),
            },
            {
              id: 'download',
              label: 'Download PDF',
              onClick: () => toast.info(`Download ${params.row.number}`),
            },
            {
              id: 'edit',
              label: 'Edit',
              onClick: () => openEdit(params.row),
            },
            {
              id: 'delete',
              label: 'Delete',
              danger: true,
              onClick: () => openDelete(params.row),
            },
          ]}
          size='small'
        />
      ),
    },
  ]

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Invoices'
        subtitle='Track what has been billed, what is due and what is late.'
        actions={
          <>
            <LoadingButton
              loading={sending === 'reminders'}
              loadingText='Sending...'
              variant='outlined'
              onClick={handleRemind}
              disabled={receivables.overdueCount === 0}
              startIcon={<SendIcon aria-hidden='true' />}>
              Remind overdue ({receivables.overdueCount})
            </LoadingButton>
            <Button variant='default' onClick={openAdd}>
              <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
              New invoice
            </Button>
          </>
        }
      />

      {/* 件数ではなく、回収の状況が分かる数字を置く */}
      <Box
        sx={{
          display: 'grid',
          gap: 4,
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            lg: 'repeat(4, minmax(0, 1fr))',
          },
          mb: 4,
        }}>
        <StatCard
          label='Outstanding'
          value={formatCurrencyCompact(receivables.outstanding)}
          caption={`${receivables.outstandingCount} unpaid invoices`}
        />
        <StatCard
          label='Overdue'
          value={formatCurrencyCompact(receivables.overdue)}
          caption={
            receivables.overdueCount > 0
              ? `${receivables.overdueCount} invoices past due`
              : 'Nothing past due'
          }
          accentColor={
            receivables.overdueCount > 0 ? 'error.textContrast' : undefined
          }
        />
        <StatCard
          label='Collected'
          value={formatCurrencyCompact(receivables.paid)}
          caption='Paid invoices'
        />
        <StatCard
          label='Collection rate'
          value={`${receivables.collectionRate}%`}
          progress={{ value: receivables.collectionRate, max: 100 }}
          caption='of billed amount'
        />
      </Box>

      {/* Status Filter */}
      <Box
        role='group'
        aria-label='Filter by status'
        sx={{ display: 'flex', gap: 2, mb: 4, flexWrap: 'wrap' }}>
        {statusFilters.map((filter) => (
          <CustomChip
            key={filter.value}
            label={`${filter.label} ${
              filter.value === 'all'
                ? invoiceList.length
                : invoiceList.filter(
                    (i) => getInvoiceStatus(i, now) === filter.value
                  ).length
            }`}
            aria-pressed={statusFilter === filter.value}
            onClick={() => setStatusFilter(filter.value)}
            variant={statusFilter === filter.value ? 'filled' : 'outlined'}
            color={statusFilter === filter.value ? 'primary' : 'default'}
            sx={{
              cursor: 'pointer',
              fontWeight: statusFilter === filter.value ? 700 : 400,
            }}
          />
        ))}
      </Box>

      <ResourceTable
        searchPlaceholder='Search…'
        columns={columns}
        rows={filteredInvoices}
        showQuickFilter
        pageSizeOptions={[10, 25]}
        initialPageSize={10}
        autoHeight
      />

      <FormDialog
        open={formOpen}
        title={editTarget ? 'Edit Invoice' : 'New Invoice'}
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        submitText={editTarget ? 'Update' : 'Create'}
        maxWidth='sm'
        fullWidth>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Invoice Number'
              value={form.number}
              onChange={(e) =>
                setForm((f) => ({ ...f, number: e.target.value }))
              }
              required
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Client'
              value={form.client}
              onChange={(e) =>
                setForm((f) => ({ ...f, client: e.target.value }))
              }
              required
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Amount (¥)'
              value={form.amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, amount: e.target.value }))
              }
              required
              fullWidth
              type='number'
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomSelect
              label='Status'
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as InvoiceStatus,
                }))
              }
              options={statusOptions}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Issue Date'
              value={form.issueDate}
              onChange={(e) =>
                setForm((f) => ({ ...f, issueDate: e.target.value }))
              }
              fullWidth
              type='date'
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Due Date'
              value={form.dueDate}
              onChange={(e) =>
                setForm((f) => ({ ...f, dueDate: e.target.value }))
              }
              fullWidth
              type='date'
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Project'
              value={form.project}
              onChange={(e) =>
                setForm((f) => ({ ...f, project: e.target.value }))
              }
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Description'
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
              fullWidth
              multiline
              rows={2}
            />
          </Grid>
        </Grid>
      </FormDialog>

      <ConfirmDialog
        open={deleteOpen}
        title='Delete Invoice'
        message={`Are you sure you want to delete "${deleteTarget?.number}"?`}
        onCancel={() => {
          setDeleteOpen(false)
          setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        confirmColor='error'
        confirmText='Delete'
      />
    </Box>
  )
}
