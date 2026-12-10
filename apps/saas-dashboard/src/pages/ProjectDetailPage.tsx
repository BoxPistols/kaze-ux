import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import EditIcon from '@mui/icons-material/Edit'
import { Box, Typography } from '@mui/material'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'

import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { CustomChip } from '@/components/ui/chip'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, NotFoundView } from '@/components/ui/feedback'
import { ActionMenu } from '@/components/ui/menu'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import { Panel } from '~/components/Panel'
import { SIMPLE_TABLE_SX } from '~/components/simpleTableSx'
import { StatusBadge } from '~/components/StatusBadge'
import {
  PRIORITY_META,
  PROJECT_HEALTH_META,
  PROJECT_STATUS_META,
  TASK_STATUS_META,
} from '~/components/statusMeta'
import { projects } from '~/data/projects'
import {
  formatCurrencyCompact,
  formatDate,
  formatRelativeDay,
} from '~/utils/format'
import {
  expectedProgress,
  getProjectHealth,
  isTaskOverdue,
} from '~/utils/projectHealth'

export const ProjectDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const project = projects.find((p) => p.id === id)

  if (!project) return <NotFoundView homePath='/projects' />

  const now = dayjs()
  const health = getProjectHealth(project, now)
  const isOpen = project.status === 'active' || project.status === 'on-hold'
  const expected = expectedProgress(project, now)
  const budgetUsed =
    project.budget > 0 ? Math.round((project.spent / project.budget) * 100) : 0
  const doneTasks = project.tasks.filter((t) => t.status === 'done').length
  const overdueTasks = project.tasks.filter((t) => isTaskOverdue(t, now)).length
  // 期限が近いものを上に、終わったものは下へ
  const tasks = [...project.tasks].sort(
    (a, b) =>
      Number(a.status === 'done') - Number(b.status === 'done') ||
      a.dueDate.localeCompare(b.dueDate)
  )

  return (
    <Box sx={{ p: 3 }}>
      <Box
        component={RouterLink}
        to='/projects'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 1,
          mb: 3,
          py: 1,
          color: 'text.secondary',
          fontSize: 13,
          textDecoration: 'none',
          '&:hover': { color: 'text.primary' },
        }}>
        <ArrowBackIcon sx={{ fontSize: 16 }} aria-hidden='true' />
        Projects
      </Box>

      <PageHeader
        title={project.name}
        subtitle={project.description}
        actions={
          <>
            <Button
              variant='outline'
              onClick={() => toast.info('Edit project')}>
              <EditIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
              Edit
            </Button>
            {/* 削除は取り返しがつかないので、主操作の隣に常設しない */}
            <ActionMenu
              items={[
                {
                  id: 'delete',
                  label: 'Delete project',
                  danger: true,
                  onClick: () => setDeleteOpen(true),
                },
              ]}
            />
          </>
        }>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          <StatusBadge {...PROJECT_STATUS_META[project.status]} />
          {health && <StatusBadge {...PROJECT_HEALTH_META[health]} />}
          <StatusBadge
            label={`${PRIORITY_META[project.priority].label} priority`}
            tone={PRIORITY_META[project.priority].tone}
            plain
          />
        </Box>
      </PageHeader>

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
          label='Progress'
          value={`${project.progress}%`}
          progress={{ value: project.progress, max: 100 }}
          caption={
            isOpen ? `${expected}% of the schedule has elapsed` : undefined
          }
        />
        <StatCard
          label='Due'
          value={formatDate(project.dueDate, now)}
          caption={
            isOpen
              ? formatRelativeDay(project.dueDate, now)
              : `Started ${formatDate(project.startDate, now)}`
          }
        />
        <StatCard
          label='Budget used'
          value={`${budgetUsed}%`}
          progress={{ value: project.spent, max: project.budget }}
          caption={`${formatCurrencyCompact(project.spent)} of ${formatCurrencyCompact(project.budget)}`}
        />
        <StatCard
          label='Tasks done'
          value={`${doneTasks}/${project.tasks.length}`}
          caption={
            overdueTasks > 0 ? `${overdueTasks} overdue` : 'None overdue'
          }
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gap: 4,
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            lg: 'minmax(0, 2fr) minmax(0, 1fr)',
          },
          alignItems: 'start',
        }}>
        <Panel title='Tasks' meta={project.tasks.length} flush>
          {tasks.length === 0 ? (
            <EmptyState
              size='compact'
              title='No tasks yet'
              description='Add tasks to track progress on this project.'
            />
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box component='table' sx={SIMPLE_TABLE_SX}>
                <thead>
                  <tr>
                    <th scope='col'>Task</th>
                    <th scope='col'>Status</th>
                    <th scope='col'>Assignee</th>
                    <th scope='col'>Due</th>
                    <th scope='col'>Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const overdue = isTaskOverdue(task, now)
                    return (
                      <tr key={task.id}>
                        <Box
                          component='td'
                          sx={{
                            fontWeight: 700,
                            color:
                              task.status === 'done'
                                ? 'text.secondary'
                                : 'text.primary',
                          }}>
                          {task.title}
                        </Box>
                        <td>
                          <StatusBadge {...TASK_STATUS_META[task.status]} />
                        </td>
                        <td>
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 2,
                              whiteSpace: 'nowrap',
                            }}>
                            <UserAvatar name={task.assignee} size='small' />
                            {task.assignee}
                          </Box>
                        </td>
                        <td>
                          <Box sx={{ whiteSpace: 'nowrap' }}>
                            {formatDate(task.dueDate, now)}
                          </Box>
                          {task.status !== 'done' && (
                            <Box
                              sx={{
                                fontSize: 12,
                                whiteSpace: 'nowrap',
                                color: overdue
                                  ? 'error.textContrast'
                                  : 'text.secondary',
                              }}>
                              {overdue
                                ? `Overdue · ${formatRelativeDay(task.dueDate, now)}`
                                : formatRelativeDay(task.dueDate, now)}
                            </Box>
                          )}
                        </td>
                        <td>
                          <StatusBadge
                            {...PRIORITY_META[task.priority]}
                            plain
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Box>
            </Box>
          )}
        </Panel>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Panel
            title='Team'
            meta={`${project.team.length + 1} ${project.team.length === 0 ? 'person' : 'people'}`}>
            <Box
              component='ul'
              sx={{
                m: 0,
                p: 0,
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}>
              {[project.owner, ...project.team].map((member, index) => (
                <Box
                  component='li'
                  key={member}
                  sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <UserAvatar name={member} size='small' />
                  <Typography variant='body2' sx={{ flex: 1 }}>
                    {member}
                  </Typography>
                  {index === 0 && (
                    <Typography variant='caption' color='text.secondary'>
                      Owner
                    </Typography>
                  )}
                </Box>
              ))}
            </Box>
          </Panel>

          <Panel title='Details'>
            <Box
              component='dl'
              sx={{
                m: 0,
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                columnGap: 4,
                rowGap: 3,
                fontSize: 14,
                '& dt': { color: 'text.secondary' },
                '& dd': { m: 0 },
              }}>
              <dt>Start</dt>
              <dd>{formatDate(project.startDate, now)}</dd>
              <dt>Due</dt>
              <dd>{formatDate(project.dueDate, now)}</dd>
              <dt>Budget</dt>
              <dd>{formatCurrencyCompact(project.budget)}</dd>
              <dt>Tags</dt>
              <dd>
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                  {project.tags.map((tag) => (
                    <CustomChip
                      key={tag}
                      label={tag}
                      size='small'
                      variant='outlined'
                    />
                  ))}
                </Box>
              </dd>
            </Box>
          </Panel>
        </Box>
      </Box>

      <ConfirmDialog
        open={deleteOpen}
        title='Delete Project'
        message={`Are you sure you want to delete "${project.name}"? This action cannot be undone.`}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false)
          toast.success('Project deleted')
          navigate('/projects')
        }}
        confirmColor='error'
        confirmText='Delete'
      />
    </Box>
  )
}
