import AddIcon from '@mui/icons-material/Add'
import { Box, Grid } from '@mui/material'
import { useMemo, useState } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { CustomChip } from '@/components/ui/chip'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { ActionMenu } from '@/components/ui/menu'
import { StatCard } from '@/components/ui/stat-card'
import { ResourceTable } from '@/components/ui/table'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import type { GridColDef } from '@mui/x-data-grid'
import type { Contact, ContactStatus } from '~/data/contacts'

import { StatusBadge } from '~/components/StatusBadge'
import { CONTACT_STATUS_META } from '~/components/statusMeta'
import { contacts as initialContacts } from '~/data/contacts'
import { daysFromToday, formatDate, formatRelativeDay } from '~/utils/format'

/** 最後の接触からこの日数を超えた見込み客は「放置」として数える */
const STALE_DAYS = 30

const STATUS_FILTERS: { value: ContactStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Customers' },
  { value: 'lead', label: 'Leads' },
  { value: 'prospect', label: 'Prospects' },
  { value: 'inactive', label: 'Inactive' },
]

const statusOptions: { value: ContactStatus; label: string }[] = [
  { value: 'active', label: 'Customer' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'lead', label: 'Lead' },
  { value: 'prospect', label: 'Prospect' },
]

const emptyForm = {
  name: '',
  email: '',
  phone: '',
  company: '',
  role: '',
  status: 'lead' as ContactStatus,
  notes: '',
}

export const ContactsPage = () => {
  const [contactList, setContactList] = useState<Contact[]>(initialContacts)
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Contact | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null)
  const [form, setForm] = useState(emptyForm)

  const [statusFilter, setStatusFilter] = useState<ContactStatus | 'all'>('all')

  const countOf = (status: ContactStatus) =>
    contactList.filter((c) => c.status === status).length
  const pipeline = countOf('lead') + countOf('prospect')
  // 商談中なのに連絡が途絶えている相手。件数より先に手を打つ対象になる
  const stale = contactList.filter(
    (c) =>
      (c.status === 'lead' || c.status === 'prospect') &&
      daysFromToday(c.lastContact) < -STALE_DAYS
  ).length

  const rows = useMemo(
    () =>
      statusFilter === 'all'
        ? contactList
        : contactList.filter((c) => c.status === statusFilter),
    [statusFilter, contactList]
  )

  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  const openEdit = (contact: Contact) => {
    setEditTarget(contact)
    setForm({
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      company: contact.company,
      role: contact.role,
      status: contact.status,
      notes: contact.notes,
    })
    setFormOpen(true)
  }

  const openDelete = (contact: Contact) => {
    setDeleteTarget(contact)
    setDeleteOpen(true)
  }

  const handleSubmit = () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast.error('Name and email are required')
      return
    }

    if (editTarget) {
      setContactList((prev) =>
        prev.map((c) =>
          c.id === editTarget.id
            ? { ...c, ...form, tags: c.tags, lastContact: c.lastContact }
            : c
        )
      )
      toast.success(`Updated contact: ${form.name}`)
    } else {
      const newContact: Contact = {
        id: `c${Date.now()}`,
        ...form,
        lastContact: new Date().toISOString().split('T')[0],
        tags: [],
      }
      setContactList((prev) => [newContact, ...prev])
      toast.success(`Added contact: ${form.name}`)
    }
    setFormOpen(false)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      setContactList((prev) => prev.filter((c) => c.id !== deleteTarget.id))
      toast.success(`Deleted contact: ${deleteTarget.name}`)
    }
    setDeleteOpen(false)
    setDeleteTarget(null)
  }

  const columns: GridColDef<Contact>[] = [
    {
      field: 'name',
      headerName: 'Contact',
      flex: 1.2,
      minWidth: 240,
      // 検索と絞り込みは描画内容ではなく列の値を見る。名前の下に出している
      // メールでも探せるよう値に含める（名前が先なので並び順は変わらない）
      valueGetter: (_value, row) => `${row.name} ${row.email}`,
      renderCell: (params) => (
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}>
          <UserAvatar name={params.row.name} size='small' />
          <Box sx={{ lineHeight: 1.35, minWidth: 0 }}>
            <Box sx={{ fontWeight: 700 }}>{params.row.name}</Box>
            <Box
              sx={{
                fontSize: 12,
                color: 'text.secondary',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}>
              {params.row.email}
            </Box>
          </Box>
        </Box>
      ),
    },
    {
      field: 'company',
      headerName: 'Company',
      flex: 1,
      minWidth: 200,
      valueGetter: (_value, row) => `${row.company} ${row.role}`,
      renderCell: (params) => (
        <Box sx={{ lineHeight: 1.35, minWidth: 0 }}>
          <Box>{params.row.company}</Box>
          <Box sx={{ fontSize: 12, color: 'text.secondary' }}>
            {params.row.role}
          </Box>
        </Box>
      ),
    },
    {
      field: 'status',
      headerName: 'Stage',
      width: 130,
      renderCell: (params) => (
        <StatusBadge {...CONTACT_STATUS_META[params.row.status]} />
      ),
    },
    {
      field: 'lastContact',
      headerName: 'Last contact',
      width: 150,
      renderCell: (params) => (
        <Box sx={{ lineHeight: 1.35 }}>
          <Box>{formatRelativeDay(params.row.lastContact)}</Box>
          <Box sx={{ fontSize: 12, color: 'text.secondary' }}>
            {formatDate(params.row.lastContact)}
          </Box>
        </Box>
      ),
    },
    {
      field: 'actions',
      headerName: '',
      width: 60,
      sortable: false,
      filterable: false,
      renderCell: (params) => (
        <ActionMenu
          ariaLabel={`Actions for ${params.row.name}`}
          items={[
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
        title='Contacts'
        subtitle='Customers, leads and prospects across your accounts.'
        actions={
          <Button variant='default' onClick={openAdd}>
            <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
            Add contact
          </Button>
        }
      />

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
        <StatCard label='All contacts' value={contactList.length} />
        <StatCard label='Customers' value={countOf('active')} />
        <StatCard
          label='In pipeline'
          value={pipeline}
          caption={`${countOf('lead')} leads, ${countOf('prospect')} prospects`}
        />
        <StatCard
          label='Going cold'
          value={stale}
          caption={`In pipeline, no contact for ${STALE_DAYS}+ days`}
        />
      </Box>

      <Box
        role='group'
        aria-label='Filter by stage'
        sx={{ display: 'flex', gap: 2, mb: 4, flexWrap: 'wrap' }}>
        {STATUS_FILTERS.map((filter) => (
          <CustomChip
            key={filter.value}
            label={`${filter.label} ${
              filter.value === 'all'
                ? contactList.length
                : countOf(filter.value)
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
        rows={rows}
        showQuickFilter
        pageSizeOptions={[10, 25]}
        initialPageSize={10}
        autoHeight
      />

      <FormDialog
        open={formOpen}
        title={editTarget ? 'Edit Contact' : 'Add Contact'}
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        submitText={editTarget ? 'Update' : 'Add'}
        maxWidth='sm'
        fullWidth>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Name'
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Email'
              value={form.email}
              onChange={(e) =>
                setForm((f) => ({ ...f, email: e.target.value }))
              }
              required
              fullWidth
              type='email'
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Phone'
              value={form.phone}
              onChange={(e) =>
                setForm((f) => ({ ...f, phone: e.target.value }))
              }
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Company'
              value={form.company}
              onChange={(e) =>
                setForm((f) => ({ ...f, company: e.target.value }))
              }
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Role'
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomSelect
              label='Status'
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as ContactStatus,
                }))
              }
              options={statusOptions}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Notes'
              value={form.notes}
              onChange={(e) =>
                setForm((f) => ({ ...f, notes: e.target.value }))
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
        title='Delete Contact'
        message={`Are you sure you want to delete "${deleteTarget?.name}"?`}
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
