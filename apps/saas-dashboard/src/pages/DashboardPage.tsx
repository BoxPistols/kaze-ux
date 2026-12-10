import AddIcon from '@mui/icons-material/Add'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { Box, LinearProgress, Skeleton, Typography } from '@mui/material'
import dayjs from 'dayjs'
import { lazy, Suspense } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'

import { UserAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/feedback'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text'

import { Panel } from '~/components/Panel'
import { SIMPLE_TABLE_SX } from '~/components/simpleTableSx'
import { StatusBadge } from '~/components/StatusBadge'
import { PROJECT_HEALTH_META } from '~/components/statusMeta'
import { activities } from '~/data/activity'
import { invoices } from '~/data/invoices'
import { projects } from '~/data/projects'
import { revenueSeries } from '~/data/revenue'
import { scheduleEvents } from '~/data/schedules'
import { getAttentionItems } from '~/utils/attention'
import {
  formatCurrencyCompact,
  formatDate,
  formatRelativeDay,
  formatRelativeTime,
} from '~/utils/format'
import {
  getOpenTasks,
  getProjectHealth,
  isTaskOverdue,
} from '~/utils/projectHealth'
import { summarizeReceivables } from '~/utils/receivables'

// チャートは別チャンクにする。KPI と要対応の一覧を先に出し、
// チャートのコードは届いてから差し込む
const RevenueChart = lazy(() =>
  import('~/components/RevenueChart').then((m) => ({ default: m.RevenueChart }))
)

const CHART_HEIGHT = 280
const CHART_MONTHS = 6
const ATTENTION_LIMIT = 6
const PROJECT_ROWS = 6
const SCHEDULE_ROWS = 4
const ACTIVITY_ROWS = 6

const LINK_SX = {
  // 文字の高さ（約 16px）しか押せなかったので、見た目を変えずに押せる高さを 32px にする
  display: 'inline-block',
  py: '8px',
  my: '-8px',
  color: 'primary.textContrast',
  fontSize: 13,
  fontWeight: 700,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
} as const

/** 締切のように開始と終了が同じ予定は、時刻を 1 つだけ出す */
const formatTimeRange = (start: string, end: string) => {
  const from = dayjs(start).format('HH:mm')
  const to = dayjs(end).format('HH:mm')
  return from === to ? from : `${from}–${to}`
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

export const DashboardPage = () => {
  const navigate = useNavigate()
  const now = dayjs()

  const activeProjects = projects.filter((p) => p.status === 'active')
  const withHealth = activeProjects.map((project) => ({
    project,
    health: getProjectHealth(project, now),
  }))
  const troubled = withHealth.filter((p) => p.health !== 'on-track').length
  // 遅れているものを上に。同じ健全性なら期限が近い順
  const HEALTH_ORDER = { 'off-track': 0, 'at-risk': 1, 'on-track': 2 }
  const projectRows = [...withHealth]
    .sort(
      (a, b) =>
        HEALTH_ORDER[a.health ?? 'on-track'] -
          HEALTH_ORDER[b.health ?? 'on-track'] ||
        a.project.dueDate.localeCompare(b.project.dueDate)
    )
    .slice(0, PROJECT_ROWS)

  const openTasks = getOpenTasks(projects)
  const overdueTasks = openTasks.filter((t) => isTaskOverdue(t, now)).length

  const receivables = summarizeReceivables(invoices, now)
  const attention = getAttentionItems(projects, invoices, now)
  const thisMonth = revenueSeries[revenueSeries.length - 1]
  const chartPoints = revenueSeries.slice(-CHART_MONTHS)

  const upcoming = scheduleEvents
    .filter((e) => dayjs(e.end).isAfter(now))
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, SCHEDULE_ROWS)

  const recentActivities = activities.slice(0, ACTIVITY_ROWS)

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Dashboard'
        subtitle={`${now.format('dddd, MMMM D')} · ${
          attention.length > 0
            ? `${plural(attention.length, 'item')} ${attention.length === 1 ? 'needs' : 'need'} your attention`
            : 'Nothing needs your attention'
        }`}
        actions={
          <Button onClick={() => navigate('/projects/new')}>
            <AddIcon sx={{ fontSize: 18, mr: 1 }} aria-hidden='true' />
            New project
          </Button>
        }
      />

      {/* KPI: 件数ではなく、判断に使う数字を置く */}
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
          label={`Revenue · ${thisMonth.label}`}
          value={formatCurrencyCompact(thisMonth.revenue)}
          progress={{ value: thisMonth.revenue, max: thisMonth.target }}
          caption={`of ${formatCurrencyCompact(thisMonth.target)} target`}
        />
        <StatCard
          label='Outstanding'
          value={formatCurrencyCompact(receivables.outstanding)}
          caption={
            receivables.overdueCount > 0
              ? `${formatCurrencyCompact(receivables.overdue)} overdue (${plural(receivables.overdueCount, 'invoice')})`
              : `${plural(receivables.outstandingCount, 'invoice')}, none overdue`
          }
        />
        <StatCard
          label='Active projects'
          value={activeProjects.length}
          caption={
            troubled > 0 ? `${troubled} behind schedule` : 'All on track'
          }
        />
        <StatCard
          label='Open tasks'
          value={openTasks.length}
          caption={
            overdueTasks > 0 ? `${overdueTasks} overdue` : 'None overdue'
          }
        />
      </Box>

      {/*
        2 本の列を独立に積む。行で揃えると、片方が短い行に空白ができる。
        狭い幅では列をほどき（display: contents）、order で「要対応」を
        KPI の直後へ上げる
      */}
      <Box
        sx={{
          display: { xs: 'flex', lg: 'grid' },
          flexDirection: 'column',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
          gap: 4,
          alignItems: { xs: 'stretch', lg: 'start' },
        }}>
        <Box
          sx={{
            display: { xs: 'contents', lg: 'flex' },
            flexDirection: 'column',
            gap: 4,
            minWidth: 0,
          }}>
          <Panel
            title='Revenue'
            meta={`Last ${CHART_MONTHS} months`}
            action={
              <Box component={RouterLink} to='/reports' sx={LINK_SX}>
                View report
              </Box>
            }
            sx={{ order: { xs: 2, lg: 0 } }}>
            <Suspense
              fallback={
                <Skeleton
                  variant='rounded'
                  height={CHART_HEIGHT + 20}
                  aria-label='Loading chart'
                />
              }>
              <RevenueChart points={chartPoints} height={CHART_HEIGHT} />
            </Suspense>
          </Panel>

          <Panel
            title='Active projects'
            meta={`${projectRows.length} of ${activeProjects.length}`}
            action={
              <Box component={RouterLink} to='/projects' sx={LINK_SX}>
                View all
              </Box>
            }
            flush
            sx={{ order: { xs: 3, lg: 0 } }}>
            <Box sx={{ overflowX: 'auto' }}>
              <Box component='table' sx={SIMPLE_TABLE_SX}>
                <thead>
                  <tr>
                    <th scope='col'>Project</th>
                    <th scope='col'>Health</th>
                    <th scope='col'>Progress</th>
                    <th scope='col'>Due</th>
                    <th scope='col'>Owner</th>
                  </tr>
                </thead>
                <tbody>
                  {projectRows.map(({ project, health }) => (
                    <tr key={project.id}>
                      <td>
                        <Box
                          component={RouterLink}
                          to={`/projects/${project.id}`}
                          sx={{
                            display: 'inline-block',
                            py: '8px',
                            my: '-8px',
                            color: 'text.primary',
                            fontWeight: 700,
                            textDecoration: 'none',
                            whiteSpace: 'nowrap',
                            '&:hover': { textDecoration: 'underline' },
                          }}>
                          {project.name}
                        </Box>
                      </td>
                      <td>
                        {health && (
                          <StatusBadge {...PROJECT_HEALTH_META[health]} />
                        )}
                      </td>
                      <td>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            minWidth: 104,
                          }}>
                          <LinearProgress
                            variant='determinate'
                            value={project.progress}
                            aria-label={`${project.name} progress`}
                            sx={{ flex: 1, height: 6, borderRadius: 3 }}
                          />
                          <Box
                            component='span'
                            className='num'
                            sx={{ minWidth: 36, color: 'text.secondary' }}>
                            {project.progress}%
                          </Box>
                        </Box>
                      </td>
                      <td>
                        <Box sx={{ whiteSpace: 'nowrap' }}>
                          {formatDate(project.dueDate, now)}
                        </Box>
                        <Box
                          sx={{
                            fontSize: 12,
                            whiteSpace: 'nowrap',
                            color:
                              health === 'off-track'
                                ? 'error.textContrast'
                                : 'text.secondary',
                          }}>
                          {formatRelativeDay(project.dueDate, now)}
                        </Box>
                      </td>
                      <td>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            whiteSpace: 'nowrap',
                          }}>
                          <UserAvatar name={project.owner} size='small' />
                          {project.owner}
                        </Box>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Panel>
        </Box>

        <Box
          sx={{
            display: { xs: 'contents', lg: 'flex' },
            flexDirection: 'column',
            gap: 4,
            minWidth: 0,
          }}>
          <Panel
            title='Needs attention'
            meta={attention.length > 0 ? attention.length : undefined}
            flush
            sx={{ order: { xs: 1, lg: 0 } }}>
            {attention.length === 0 ? (
              <EmptyState
                size='compact'
                title='You are all caught up'
                description='No overdue invoices, late projects or overdue tasks.'
              />
            ) : (
              <Box component='ul' sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {attention.slice(0, ATTENTION_LIMIT).map((item) => (
                  <Box
                    component='li'
                    key={item.id}
                    sx={{ borderTop: 1, borderColor: 'divider' }}>
                    <Box
                      component={RouterLink}
                      to={item.href}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3,
                        px: 5,
                        py: 3,
                        color: 'text.primary',
                        textDecoration: 'none',
                        '&:hover': { bgcolor: 'action.hover' },
                      }}>
                      {/* 深刻度は形でも分ける（丸に ! / 三角）。色だけにしない */}
                      {item.severity === 'critical' ? (
                        <ErrorOutlineIcon
                          titleAccess='Critical'
                          sx={{ fontSize: 20, color: 'error.textContrast' }}
                        />
                      ) : (
                        <WarningAmberIcon
                          titleAccess='Warning'
                          sx={{ fontSize: 20, color: 'warning.textContrast' }}
                        />
                      )}
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography
                          variant='body2'
                          noWrap
                          sx={{ fontWeight: 700 }}>
                          {item.title}
                        </Typography>
                        <Typography
                          variant='caption'
                          color='text.secondary'
                          component='p'
                          noWrap>
                          {item.detail}
                        </Typography>
                      </Box>
                      <ChevronRightIcon
                        aria-hidden='true'
                        sx={{ fontSize: 18, color: 'text.secondary' }}
                      />
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
            {attention.length > ATTENTION_LIMIT && (
              <Typography
                variant='caption'
                color='text.secondary'
                component='p'
                sx={{ px: 5, py: 3, borderTop: 1, borderColor: 'divider' }}>
                +{attention.length - ATTENTION_LIMIT} more
              </Typography>
            )}
          </Panel>

          <Panel
            title='Schedule'
            action={
              <Box component={RouterLink} to='/calendar' sx={LINK_SX}>
                Open calendar
              </Box>
            }
            flush
            sx={{ order: { xs: 4, lg: 0 } }}>
            {upcoming.length === 0 ? (
              <EmptyState
                size='compact'
                title='Nothing scheduled'
                description='No upcoming events this month.'
              />
            ) : (
              <Box component='ul' sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {upcoming.map((event) => (
                  <Box
                    component='li'
                    key={event.id}
                    sx={{
                      display: 'flex',
                      gap: 4,
                      px: 5,
                      py: 3,
                      borderTop: 1,
                      borderColor: 'divider',
                    }}>
                    <Box sx={{ width: 76, flexShrink: 0 }}>
                      <Typography variant='body2' sx={{ fontWeight: 700 }}>
                        {formatRelativeDay(event.start, now).startsWith('in ')
                          ? formatDate(event.start, now)
                          : formatRelativeDay(event.start, now)}
                      </Typography>
                      <Typography
                        variant='caption'
                        color='text.secondary'
                        sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatTimeRange(event.start, event.end)}
                      </Typography>
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant='body2' noWrap>
                        {event.title}
                      </Typography>
                      <Typography variant='caption' color='text.secondary'>
                        {event.type.charAt(0).toUpperCase() +
                          event.type.slice(1)}
                        {event.attendees?.length
                          ? ` · ${plural(event.attendees.length, 'attendee')}`
                          : ''}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Panel>

          <Panel title='Recent activity' flush sx={{ order: { xs: 5, lg: 0 } }}>
            <Box component='ul' sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {recentActivities.map((activity) => (
                <Box
                  component='li'
                  key={activity.id}
                  sx={{
                    display: 'flex',
                    gap: 3,
                    px: 5,
                    py: 3,
                    borderTop: 1,
                    borderColor: 'divider',
                  }}>
                  <UserAvatar name={activity.user} size='small' />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant='body2'>{activity.message}</Typography>
                    <Typography variant='caption' color='text.secondary'>
                      {activity.user} ·{' '}
                      {formatRelativeTime(activity.timestamp, now)}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </Panel>
        </Box>
      </Box>
    </Box>
  )
}
