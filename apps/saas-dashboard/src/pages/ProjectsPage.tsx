import AddIcon from '@mui/icons-material/Add'
import { Box, Grid, LinearProgress } from '@mui/material'
import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'

import { CustomSelect } from '@/components/Form/CustomSelect'
import { CustomTextField } from '@/components/Form/CustomTextField'
import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { CustomChip } from '@/components/ui/chip'
import { ConfirmDialog, FormDialog } from '@/components/ui/dialog'
import { ActionMenu } from '@/components/ui/menu'
import { ResourceTable } from '@/components/ui/table'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import type { GridColDef, GridRowParams } from '@mui/x-data-grid'
import type { Project, ProjectStatus, ProjectPriority } from '~/data/projects'

import { StatusBadge } from '~/components/StatusBadge'
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
  PROJECT_STATUS_META,
} from '~/components/statusMeta'
import { projects as initialProjects } from '~/data/projects'
import { daysFromToday, formatDate, formatRelativeDay } from '~/utils/format'
import { getProjectHealth } from '~/utils/projectHealth'

const filterOptions: { value: ProjectStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'on-hold', label: 'On hold' },
  { value: 'draft', label: 'Draft' },
  { value: 'completed', label: 'Completed' },
]

// 優先度は重い順に並べる。文字列のまま並べると critical < high < low < medium になる
const PRIORITY_RANK: Record<ProjectPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const statusOptions: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'completed', label: 'Completed' },
  { value: 'on-hold', label: 'On Hold' },
  { value: 'cancelled', label: 'Cancelled' },
]

const priorityOptions: { value: ProjectPriority; label: string }[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

const emptyForm = {
  name: '',
  description: '',
  status: 'active' as ProjectStatus,
  priority: 'medium' as ProjectPriority,
  owner: '',
  dueDate: '',
}

export const ProjectsPage = () => {
  const navigate = useNavigate()
  const [projectList, setProjectList] = useState<Project[]>(initialProjects)
  const [filter, setFilter] = useState<ProjectStatus | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Project | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [form, setForm] = useState(emptyForm)

  const filteredProjects = useMemo(() => {
    if (filter === 'all') return projectList
    return projectList.filter((p) => p.status === filter)
  }, [filter, projectList])

  const behindCount = projectList.filter((p) => {
    const health = getProjectHealth(p)
    return health === 'at-risk' || health === 'off-track'
  }).length

  const openEdit = (project: Project) => {
    setEditTarget(project)
    setForm({
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      owner: project.owner,
      dueDate: project.dueDate,
    })
    setFormOpen(true)
  }

  const openDelete = (project: Project) => {
    setDeleteTarget(project)
    setDeleteOpen(true)
  }

  const handleSubmit = () => {
    if (!form.name.trim()) {
      toast.error('Project name is required')
      return
    }

    if (editTarget) {
      setProjectList((prev) =>
        prev.map((p) => (p.id === editTarget.id ? { ...p, ...form } : p))
      )
      toast.success(`Updated project: ${form.name}`)
    }
    setFormOpen(false)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      setProjectList((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      toast.success(`Deleted project: ${deleteTarget.name}`)
    }
    setDeleteOpen(false)
    setDeleteTarget(null)
  }

  const columns: GridColDef<Project>[] = [
    {
      field: 'name',
      headerName: 'Project',
      flex: 1.5,
      minWidth: 200,
      renderCell: (params) => (
        <Box component='span' sx={{ fontWeight: 700 }}>
          {params.value}
        </Box>
      ),
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 120,
      renderCell: (params) => (
        <StatusBadge {...PROJECT_STATUS_META[params.row.status]} />
      ),
    },
    {
      field: 'health',
      headerName: 'Health',
      width: 120,
      sortable: false,
      // 進行中の案件だけに付く。期間に対する進捗の遅れから導く。
      // 行に health の値は無いので、絞り込みと検索が表示名を見られるよう値も返す
      valueGetter: (_value, row) => {
        const health = getProjectHealth(row)
        return health ? PROJECT_HEALTH_META[health].label : ''
      },
      renderCell: (params) => {
        const health = getProjectHealth(params.row)
        return health ? <StatusBadge {...PROJECT_HEALTH_META[health]} /> : null
      },
    },
    {
      field: 'priority',
      headerName: 'Priority',
      width: 110,
      sortComparator: (a: ProjectPriority, b: ProjectPriority) =>
        PRIORITY_RANK[a] - PRIORITY_RANK[b],
      renderCell: (params) => (
        <StatusBadge {...PRIORITY_META[params.row.priority]} plain />
      ),
    },
    {
      field: 'owner',
      headerName: 'Owner',
      width: 180,
      renderCell: (params) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <UserAvatar name={params.value} size='small' />
          {params.value}
        </Box>
      ),
    },
    {
      field: 'dueDate',
      headerName: 'Due',
      width: 150,
      renderCell: (params) => {
        const done =
          params.row.status === 'completed' || params.row.status === 'cancelled'
        const late = !done && daysFromToday(params.row.dueDate) < 0
        return (
          <Box sx={{ lineHeight: 1.35 }}>
            <Box>{formatDate(params.row.dueDate)}</Box>
            {/* 終わった案件に「3 か月前」と出しても遅延に見えるだけなので出さない */}
            {!done && (
              <Box
                sx={{
                  fontSize: 12,
                  color: late ? 'error.textContrast' : 'text.secondary',
                }}>
                {late
                  ? `Overdue · ${formatRelativeDay(params.row.dueDate)}`
                  : formatRelativeDay(params.row.dueDate)}
              </Box>
            )}
          </Box>
        )
      },
    },
    {
      field: 'progress',
      headerName: 'Progress',
      width: 150,
      renderCell: (params) => (
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
          <LinearProgress
            variant='determinate'
            value={params.value}
            aria-label={`${params.row.name} progress`}
            sx={{ flex: 1, height: 6, borderRadius: 3 }}
          />
          <Box
            component='span'
            sx={{
              fontSize: 13,
              minWidth: 36,
              textAlign: 'right',
              fontVariantNumeric: 'tabular-nums',
            }}>
            {params.value}%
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
          items={[
            {
              id: 'view',
              label: 'View Details',
              onClick: () => navigate(`/projects/${params.row.id}`),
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
        title='Projects'
        subtitle={`${projectList.length} projects · ${behindCount} behind schedule`}
        actions={
          <Button variant='default' onClick={() => navigate('/projects/new')}>
            <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
            New project
          </Button>
        }
      />

      <Box
        role='group'
        aria-label='Filter by status'
        sx={{ display: 'flex', gap: 2, mb: 4, flexWrap: 'wrap' }}>
        {filterOptions.map((opt) => (
          <CustomChip
            key={opt.value}
            label={`${opt.label} ${
              opt.value === 'all'
                ? projectList.length
                : projectList.filter((p) => p.status === opt.value).length
            }`}
            aria-pressed={filter === opt.value}
            onClick={() => setFilter(opt.value)}
            variant={filter === opt.value ? 'filled' : 'outlined'}
            color={filter === opt.value ? 'primary' : 'default'}
            sx={{
              cursor: 'pointer',
              fontWeight: filter === opt.value ? 700 : 400,
            }}
          />
        ))}
      </Box>

      <ResourceTable
        searchPlaceholder='Search…'
        columns={columns}
        rows={filteredProjects}
        showQuickFilter
        onRowClick={(params: GridRowParams<Project>) =>
          navigate(`/projects/${params.row.id}`)
        }
        pageSizeOptions={[10, 20]}
        initialPageSize={10}
        density='standard'
        autoHeight
      />

      <FormDialog
        open={formOpen}
        title='Edit Project'
        onSubmit={handleSubmit}
        onCancel={() => setFormOpen(false)}
        submitText='Update'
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
              label='Status'
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  status: e.target.value as ProjectStatus,
                }))
              }
              options={statusOptions}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomSelect
              label='Priority'
              value={form.priority}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  priority: e.target.value as ProjectPriority,
                }))
              }
              options={priorityOptions}
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <CustomTextField
              label='Owner'
              value={form.owner}
              onChange={(e) =>
                setForm((f) => ({ ...f, owner: e.target.value }))
              }
              fullWidth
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
        </Grid>
      </FormDialog>

      <ConfirmDialog
        open={deleteOpen}
        title='Delete Project'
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
