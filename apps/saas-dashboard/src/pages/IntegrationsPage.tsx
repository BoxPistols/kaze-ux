import AddIcon from '@mui/icons-material/Add'
import AssignmentIcon from '@mui/icons-material/Assignment'
import ChatIcon from '@mui/icons-material/Chat'
import CloudIcon from '@mui/icons-material/Cloud'
import CodeIcon from '@mui/icons-material/Code'
import ExtensionIcon from '@mui/icons-material/Extension'
import PaymentIcon from '@mui/icons-material/Payment'
import SettingsIcon from '@mui/icons-material/Settings'
import StorageIcon from '@mui/icons-material/Storage'
import { Box, Grid, Typography } from '@mui/material'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { ActionMenu } from '@/components/ui/menu'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import type { StatusMeta } from '~/components/statusMeta'
import type { Integration, IntegrationStatus } from '~/data/integrations'

import { StatusBadge } from '~/components/StatusBadge'
import { integrations as initialIntegrations } from '~/data/integrations'
import { formatRelativeTime } from '~/utils/format'

const INTEGRATION_STATUS_META: Record<IntegrationStatus, StatusMeta> = {
  connected: { label: 'Connected', tone: 'success' },
  disconnected: { label: 'Not connected', tone: 'neutral' },
  error: { label: 'Sync failed', tone: 'error' },
  pending: { label: 'Pending', tone: 'warning' },
}

const iconMap: Record<string, ReactNode> = {
  slack: <ChatIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  github: <CodeIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  aws: <CloudIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  jira: <AssignmentIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  'google-drive': <StorageIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  stripe: <PaymentIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  settings: <SettingsIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
  extension: <ExtensionIcon sx={{ fontSize: 22 }} aria-hidden='true' />,
}

const iconOptions = [
  { value: 'extension', label: 'Extension' },
  { value: 'slack', label: 'Chat' },
  { value: 'github', label: 'Code' },
  { value: 'aws', label: 'Cloud' },
  { value: 'jira', label: 'Assignment' },
  { value: 'google-drive', label: 'Storage' },
  { value: 'stripe', label: 'Payment' },
  { value: 'settings', label: 'Settings' },
]

const categoryOptions = [
  { value: 'Communication', label: 'Communication' },
  { value: 'Development', label: 'Development' },
  { value: 'Infrastructure', label: 'Infrastructure' },
  { value: 'Project Management', label: 'Project Management' },
  { value: 'Storage', label: 'Storage' },
  { value: 'Finance', label: 'Finance' },
  { value: 'Other', label: 'Other' },
]

const statusOptions: { value: IntegrationStatus; label: string }[] = [
  { value: 'connected', label: 'Connected' },
  { value: 'disconnected', label: 'Disconnected' },
  { value: 'pending', label: 'Pending' },
]

type FormState = {
  name: string
  description: string
  icon: string
  category: string
  status: IntegrationStatus
  apiKey: string
  webhookUrl: string
}

const emptyForm: FormState = {
  name: '',
  description: '',
  icon: 'extension',
  category: 'Other',
  status: 'disconnected',
  apiKey: '',
  webhookUrl: '',
}

export const IntegrationsPage = () => {
  const [integrationList, setIntegrationList] =
    useState<Integration[]>(initialIntegrations)
  const [formOpen, setFormOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Integration | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Integration | null>(null)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [disconnectTarget, setDisconnectTarget] = useState<Integration | null>(
    null
  )
  const [form, setForm] = useState<FormState>(emptyForm)

  // --- Create ---
  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  // --- Update ---
  const openEdit = (integration: Integration) => {
    setEditTarget(integration)
    setForm({
      name: integration.name,
      description: integration.description,
      icon: integration.icon,
      category: integration.category,
      status: integration.status,
      apiKey: integration.apiKey ?? '',
      webhookUrl: integration.webhookUrl ?? '',
    })
    setFormOpen(true)
  }

  const handleSubmit = () => {
    if (!form.name.trim()) {
      toast.error('Name is required')
      return
    }

    if (editTarget) {
      setIntegrationList((prev) =>
        prev.map((i) =>
          i.id === editTarget.id
            ? {
                ...i,
                name: form.name,
                description: form.description,
                icon: form.icon,
                category: form.category,
                status: form.status,
                apiKey: form.apiKey || undefined,
                webhookUrl: form.webhookUrl || undefined,
                lastSync:
                  form.status === 'connected'
                    ? (i.lastSync ?? new Date().toISOString())
                    : form.status === 'disconnected'
                      ? undefined
                      : i.lastSync,
              }
            : i
        )
      )
      toast.success(`Updated integration: ${form.name}`)
    } else {
      const newIntegration: Integration = {
        id: `int${Date.now()}`,
        name: form.name,
        description: form.description,
        icon: form.icon,
        category: form.category,
        status: form.status,
        apiKey: form.apiKey || undefined,
        webhookUrl: form.webhookUrl || undefined,
        lastSync:
          form.status === 'connected' ? new Date().toISOString() : undefined,
      }
      setIntegrationList((prev) => [...prev, newIntegration])
      toast.success(`Added integration: ${form.name}`)
    }
    setFormOpen(false)
  }

  // --- Delete ---
  const openDelete = (integration: Integration) => {
    setDeleteTarget(integration)
    setDeleteOpen(true)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      setIntegrationList((prev) => prev.filter((i) => i.id !== deleteTarget.id))
      toast.success(`Removed integration: ${deleteTarget.name}`)
    }
    setDeleteOpen(false)
    setDeleteTarget(null)
  }

  // --- Connect / Disconnect toggle ---
  const handleToggle = (integration: Integration) => {
    if (integration.status === 'connected') {
      setDisconnectTarget(integration)
      setDisconnectOpen(true)
    } else {
      setIntegrationList((prev) =>
        prev.map((i) =>
          i.id === integration.id
            ? {
                ...i,
                status: 'connected' as const,
                lastSync: new Date().toISOString(),
              }
            : i
        )
      )
      toast.success(`Connected to ${integration.name}`)
    }
  }

  const handleDisconnect = () => {
    if (disconnectTarget) {
      setIntegrationList((prev) =>
        prev.map((i) =>
          i.id === disconnectTarget.id
            ? { ...i, status: 'disconnected' as const, lastSync: undefined }
            : i
        )
      )
      toast.success(`Disconnected from ${disconnectTarget.name}`)
    }
    setDisconnectOpen(false)
    setDisconnectTarget(null)
  }

  const failing = integrationList.filter((i) => i.status === 'error').length

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Integrations'
        subtitle={`${
          integrationList.filter((i) => i.status === 'connected').length
        } of ${integrationList.length} connected${
          failing > 0
            ? ` · ${failing} ${failing === 1 ? 'needs' : 'need'} attention`
            : ''
        }`}
        actions={
          <Button variant='default' onClick={openAdd}>
            <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
            Add integration
          </Button>
        }
      />

      <Grid container spacing={4}>
        {integrationList.map((integration) => {
          const { status } = integration
          return (
            <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={integration.id}>
              <Card sx={{ height: '100%' }}>
                <CardContent
                  className='p-5'
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%',
                  }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: 2,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: 'action.hover',
                        color: 'text.secondary',
                        flexShrink: 0,
                      }}>
                      {iconMap[integration.icon] ?? iconMap.extension}
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        component='h2'
                        variant='subtitle1'
                        noWrap
                        sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                        {integration.name}
                      </Typography>
                      <Typography variant='caption' color='text.secondary'>
                        {integration.category}
                      </Typography>
                    </Box>
                    <ActionMenu
                      ariaLabel={`Actions for ${integration.name}`}
                      items={[
                        {
                          id: 'edit',
                          label: 'Settings',
                          onClick: () => openEdit(integration),
                        },
                        ...(status === 'connected'
                          ? [
                              {
                                id: 'disconnect',
                                label: 'Disconnect',
                                onClick: () => handleToggle(integration),
                              },
                            ]
                          : []),
                        {
                          id: 'delete',
                          label: 'Remove',
                          danger: true,
                          onClick: () => openDelete(integration),
                        },
                      ]}
                      size='small'
                    />
                  </Box>

                  <Typography
                    variant='body2'
                    color='text.secondary'
                    sx={{ mt: 3, flex: 1 }}>
                    {integration.description}
                  </Typography>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 2,
                      mt: 4,
                      pt: 4,
                      borderTop: 1,
                      borderColor: 'divider',
                      minHeight: 56,
                    }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <StatusBadge {...INTEGRATION_STATUS_META[status]} />
                      {integration.lastSync && (
                        <Typography
                          variant='caption'
                          color='text.secondary'
                          component='p'
                          sx={{ mt: 1 }}>
                          {status === 'error'
                            ? 'Last successful sync'
                            : 'Synced'}{' '}
                          {/* 文中に置くので相対表記の頭だけ小文字にする（月名は崩さない） */}
                          {formatRelativeTime(integration.lastSync).replace(
                            /^(Yesterday|Just)/,
                            (word) => word.toLowerCase()
                          )}
                        </Typography>
                      )}
                    </Box>
                    {/*
                      接続済みに「切断」を主ボタンで置かない（押す理由が一番
                      薄い操作が一番目立つ）。失敗中こそ再接続を押せるようにする
                    */}
                    {status === 'connected' ? (
                      <Button
                        variant='outline'
                        size='sm'
                        onClick={() => openEdit(integration)}>
                        Manage
                      </Button>
                    ) : (
                      <Button
                        variant='default'
                        size='sm'
                        onClick={() => handleToggle(integration)}>
                        {status === 'error' ? 'Reconnect' : 'Connect'}
                      </Button>
                    )}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          )
        })}
      </Grid>

      {/* Add / Edit FormDialog */}
      <FormDialog
        open={formOpen}
        title={editTarget ? 'Edit Integration' : 'Add Integration'}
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
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomSelect
              label='Icon'
              value={form.icon}
              onChange={(_e, v) => setForm((f) => ({ ...f, icon: String(v) }))}
              options={iconOptions}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomSelect
              label='Category'
              value={form.category}
              onChange={(_e, v) =>
                setForm((f) => ({ ...f, category: String(v) }))
              }
              options={categoryOptions}
              fullWidth
            />
          </Grid>
          {editTarget && (
            <Grid size={{ xs: 12 }}>
              <CustomSelect
                label='Status'
                value={form.status}
                onChange={(_e, v) =>
                  setForm((f) => ({
                    ...f,
                    status: String(v) as IntegrationStatus,
                  }))
                }
                options={statusOptions}
                fullWidth
              />
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='API Key'
              value={form.apiKey}
              onChange={(e) =>
                setForm((f) => ({ ...f, apiKey: e.target.value }))
              }
              fullWidth
              type='password'
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CustomTextField
              label='Webhook URL'
              value={form.webhookUrl}
              onChange={(e) =>
                setForm((f) => ({ ...f, webhookUrl: e.target.value }))
              }
              fullWidth
            />
          </Grid>
        </Grid>
      </FormDialog>

      {/* Delete ConfirmDialog */}
      <ConfirmDialog
        open={deleteOpen}
        title='Remove Integration'
        message={`Are you sure you want to remove "${deleteTarget?.name}"? This will permanently delete the integration and its configuration.`}
        onCancel={() => {
          setDeleteOpen(false)
          setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        confirmColor='error'
        confirmText='Remove'
      />

      {/* Disconnect ConfirmDialog */}
      <ConfirmDialog
        open={disconnectOpen}
        title='Disconnect Integration'
        message={`Are you sure you want to disconnect "${disconnectTarget?.name}"? This may affect related automations.`}
        onCancel={() => {
          setDisconnectOpen(false)
          setDisconnectTarget(null)
        }}
        onConfirm={handleDisconnect}
        confirmColor='error'
        confirmText='Disconnect'
      />
    </Box>
  )
}
