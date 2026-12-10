import BarChartIcon from '@mui/icons-material/BarChart'
import DownloadIcon from '@mui/icons-material/Download'
import PrintIcon from '@mui/icons-material/Print'
import TableChartIcon from '@mui/icons-material/TableChart'
import { Box, LinearProgress, Skeleton, Typography } from '@mui/material'
import dayjs from 'dayjs'
import { lazy, Suspense, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'

import { ButtonGroup } from '@/components/ui/button-group'
import { SplitButton } from '@/components/ui/split-button'
import { StatCard } from '@/components/ui/stat-card'
import { PageHeader } from '@/components/ui/text'
import { toast } from '@/components/ui/toast'

import { Panel } from '~/components/Panel'
import { SIMPLE_TABLE_SX } from '~/components/simpleTableSx'
import { StatusBadge } from '~/components/StatusBadge'
import { invoices } from '~/data/invoices'
import { projects } from '~/data/projects'
import { revenueSeries, type RevenuePoint } from '~/data/revenue'
import { downloadCsv, toCsv } from '~/utils/csv'
import { formatCurrency, formatCurrencyCompact } from '~/utils/format'
import { summarizeReceivables } from '~/utils/receivables'

const RevenueChart = lazy(() =>
  import('~/components/RevenueChart').then((m) => ({ default: m.RevenueChart }))
)

/** 月次の実績表。画面の「Table」表示と、印刷用の明細の両方で使う */
const MonthlyTable = ({ points }: { points: RevenuePoint[] }) => (
  <Box sx={{ overflowX: 'auto' }}>
    <Box component='table' sx={SIMPLE_TABLE_SX}>
      <thead>
        <tr>
          <th scope='col'>Month</th>
          <th scope='col' className='num'>
            Revenue
          </th>
          <th scope='col' className='num'>
            Target
          </th>
          <th scope='col' className='num'>
            Variance
          </th>
        </tr>
      </thead>
      <tbody>
        {points.map((p) => {
          const variance = p.revenue - p.target
          return (
            <tr key={p.month}>
              <td>{dayjs(p.month).format('MMM YYYY')}</td>
              <td className='num'>{formatCurrency(p.revenue)}</td>
              <td className='num'>{formatCurrency(p.target)}</td>
              <Box
                component='td'
                className='num'
                sx={{
                  color:
                    variance < 0
                      ? 'error.textContrast'
                      : 'success.textContrast',
                }}>
                {/* 符号を必ず付ける。色だけで過不足を伝えない */}
                {variance < 0 ? '−' : '+'}
                {formatCurrency(Math.abs(variance))}
              </Box>
            </tr>
          )
        })}
      </tbody>
    </Box>
  </Box>
)

const CHART_HEIGHT = 300
const BUDGET_ROWS = 8
/** 消化率が進捗をこれ以上（ポイント）上回ったら、予算超過の恐れとして示す */
const OVER_PACE_GAP = 15

const PERIOD_OPTIONS = [
  { value: '6', label: '6 months' },
  { value: '12', label: '12 months' },
]

const VIEW_OPTIONS = [
  {
    value: 'chart',
    label: 'Chart',
    icon: <BarChartIcon fontSize='small' aria-hidden='true' />,
  },
  {
    value: 'table',
    label: 'Table',
    icon: <TableChartIcon fontSize='small' aria-hidden='true' />,
  },
]

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0

export const ReportsPage = () => {
  const [months, setMonths] = useState(6)
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const now = dayjs()

  const points = revenueSeries.slice(-months)
  const previous = revenueSeries.slice(-months * 2, -months)
  const revenue = sum(points.map((p) => p.revenue))
  const target = sum(points.map((p) => p.target))
  const previousRevenue = sum(previous.map((p) => p.revenue))
  // 比較できる前期間がある時だけ増減を出す（12 か月表示では前年のデータが無い）
  const change =
    previous.length === months && previousRevenue > 0
      ? ((revenue - previousRevenue) / previousRevenue) * 100
      : null

  const receivables = summarizeReceivables(invoices, now)
  const agingMax = Math.max(...receivables.aging.map((b) => b.amount), 1)

  const tracked = projects.filter(
    (p) => p.status === 'active' || p.status === 'on-hold'
  )
  const totalBudget = sum(tracked.map((p) => p.budget))
  const totalSpent = sum(tracked.map((p) => p.spent))
  const budgetRows = [...tracked]
    .sort((a, b) => b.budget - a.budget)
    .slice(0, BUDGET_ROWS)
    .map((p) => {
      const used = percent(p.spent, p.budget)
      return { ...p, used, overPace: used - p.progress >= OVER_PACE_GAP }
    })

  const exportCsv = () => {
    downloadCsv(
      `revenue-${now.format('YYYY-MM-DD')}.csv`,
      toCsv(
        ['Month', 'Revenue', 'Target', 'Variance'],
        points.map((p) => [
          dayjs(p.month).format('YYYY-MM'),
          p.revenue,
          p.target,
          p.revenue - p.target,
        ])
      )
    )
    toast.success(`Exported ${points.length} months of revenue as CSV`)
  }

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title='Reports'
        subtitle='Revenue, receivables and budget across your workspace.'
        actions={
          <>
            <ButtonGroup
              aria-label='Period'
              options={PERIOD_OPTIONS}
              value={String(months)}
              onChange={(v) => setMonths(Number(v))}
            />
            <SplitButton
              label='Export CSV'
              icon={<DownloadIcon fontSize='small' aria-hidden='true' />}
              onClick={exportCsv}
              options={[
                {
                  value: 'print',
                  label: 'Print report',
                  icon: <PrintIcon fontSize='small' aria-hidden='true' />,
                },
              ]}
              onOptionClick={() => window.print()}
              variant='outlined'
            />
          </>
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
        <StatCard
          label='Revenue'
          value={formatCurrencyCompact(revenue)}
          trend={
            change === null
              ? undefined
              : {
                  direction: change >= 0 ? 'up' : 'down',
                  value: `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
                }
          }
          caption={
            change === null
              ? `Last ${months} months`
              : `vs previous ${months} months`
          }
        />
        <StatCard
          label='Target attainment'
          value={`${percent(revenue, target)}%`}
          progress={{ value: revenue, max: target }}
          caption={`of ${formatCurrencyCompact(target)} target`}
        />
        <StatCard
          label='Collection rate'
          value={`${receivables.collectionRate}%`}
          caption={`${formatCurrencyCompact(receivables.outstanding)} still outstanding`}
        />
        <StatCard
          label='Budget used'
          value={`${percent(totalSpent, totalBudget)}%`}
          progress={{ value: totalSpent, max: totalBudget }}
          caption={`${formatCurrencyCompact(totalSpent)} of ${formatCurrencyCompact(totalBudget)}`}
        />
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <Panel
          title='Revenue vs target'
          meta={`Last ${months} months`}
          action={
            <ButtonGroup
              aria-label='View'
              options={VIEW_OPTIONS}
              value={view}
              onChange={(v) => setView(v === 'table' ? 'table' : 'chart')}
              size='small'
            />
          }
          flush={view === 'table'}>
          {view === 'chart' ? (
            <>
              <Suspense
                fallback={
                  <Skeleton
                    variant='rounded'
                    height={CHART_HEIGHT + 20}
                    aria-label='Loading chart'
                    sx={{ displayPrint: 'none' }}
                  />
                }>
                <RevenueChart points={points} height={CHART_HEIGHT} />
              </Suspense>
              {/* 印刷では必ず明細の表を付ける。チャートの読み込み中に
                  印刷しても、月次の数字が抜けない */}
              <Box sx={{ display: 'none', displayPrint: 'block', mt: 4 }}>
                <MonthlyTable points={points} />
              </Box>
            </>
          ) : (
            <MonthlyTable points={points} />
          )}
        </Panel>

        <Box
          sx={{
            display: 'grid',
            gap: 4,
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              lg: 'minmax(0, 1fr) minmax(0, 2fr)',
            },
            alignItems: 'start',
          }}>
          <Panel
            title='Receivables aging'
            action={
              <Box
                component={RouterLink}
                to='/invoices'
                sx={{
                  display: 'inline-block',
                  py: '8px',
                  my: '-8px',
                  color: 'primary.textContrast',
                  fontSize: 13,
                  fontWeight: 700,
                  textDecoration: 'none',
                  '&:hover': { textDecoration: 'underline' },
                }}>
                View invoices
              </Box>
            }>
            <Box
              component='ul'
              sx={{
                m: 0,
                p: 0,
                listStyle: 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}>
              {receivables.aging.map((bucket) => (
                <Box component='li' key={bucket.id}>
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 2,
                      mb: 1.5,
                    }}>
                    <Typography variant='body2'>{bucket.label}</Typography>
                    <Typography
                      variant='body2'
                      sx={{
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                      {formatCurrency(bucket.amount)}
                      <Box
                        component='span'
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 400,
                          ml: 1.5,
                        }}>
                        ({bucket.count})
                      </Box>
                    </Typography>
                  </Box>
                  {/*
                    LinearProgress は溝にも系列色を薄く敷くため、0 円の行にも
                    赤い帯が出て「延滞がある」ように見える。溝は無彩色にする
                  */}
                  <Box
                    aria-hidden='true'
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      bgcolor: 'action.hover',
                      overflow: 'hidden',
                    }}>
                    <Box
                      sx={{
                        height: '100%',
                        borderRadius: 3,
                        width: `${(bucket.amount / agingMax) * 100}%`,
                        bgcolor:
                          bucket.id === 'current'
                            ? 'primary.main'
                            : 'error.main',
                      }}
                    />
                  </Box>
                </Box>
              ))}
            </Box>
            <Typography
              variant='caption'
              color='text.secondary'
              component='p'
              sx={{ mt: 4 }}>
              {formatCurrency(receivables.outstanding)} outstanding across{' '}
              {receivables.outstandingCount} invoices.{' '}
              {formatCurrency(receivables.paid)} collected.
            </Typography>
          </Panel>

          <Panel
            title='Budget by project'
            meta={`Top ${budgetRows.length} by budget`}
            flush>
            <Box sx={{ overflowX: 'auto' }}>
              <Box component='table' sx={SIMPLE_TABLE_SX}>
                <thead>
                  <tr>
                    <th scope='col'>Project</th>
                    <th scope='col' className='num'>
                      Budget
                    </th>
                    <th scope='col' className='num'>
                      Spent
                    </th>
                    <th scope='col'>Used</th>
                    <th scope='col' className='num'>
                      Progress
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {budgetRows.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            whiteSpace: 'nowrap',
                          }}>
                          <Box
                            component={RouterLink}
                            to={`/projects/${p.id}`}
                            sx={{
                              display: 'inline-block',
                              py: '6px',
                              my: '-6px',
                              color: 'text.primary',
                              fontWeight: 700,
                              textDecoration: 'none',
                              '&:hover': { textDecoration: 'underline' },
                            }}>
                            {p.name}
                          </Box>
                          {p.overPace && (
                            <StatusBadge label='Over pace' tone='warning' />
                          )}
                        </Box>
                      </td>
                      <td className='num'>{formatCurrencyCompact(p.budget)}</td>
                      <td className='num'>{formatCurrencyCompact(p.spent)}</td>
                      <td>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            minWidth: 120,
                          }}>
                          <LinearProgress
                            variant='determinate'
                            value={Math.min(p.used, 100)}
                            color={p.overPace ? 'warning' : 'primary'}
                            aria-label={`${p.name} budget used`}
                            sx={{ flex: 1, height: 6, borderRadius: 3 }}
                          />
                          <Box
                            component='span'
                            className='num'
                            sx={{ minWidth: 36 }}>
                            {p.used}%
                          </Box>
                        </Box>
                      </td>
                      <td className='num'>{p.progress}%</td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Panel>
        </Box>
      </Box>
    </Box>
  )
}
