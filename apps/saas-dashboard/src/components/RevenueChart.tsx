import { Box, Typography, useTheme } from '@mui/material'
import { BarPlot } from '@mui/x-charts/BarChart'
import { ChartContainer } from '@mui/x-charts/ChartContainer'
import { ChartsAxisHighlight } from '@mui/x-charts/ChartsAxisHighlight'
import { ChartsGrid } from '@mui/x-charts/ChartsGrid'
import { ChartsTooltip } from '@mui/x-charts/ChartsTooltip'
import { ChartsXAxis } from '@mui/x-charts/ChartsXAxis'
import { ChartsYAxis } from '@mui/x-charts/ChartsYAxis'
import { LinePlot, MarkPlot } from '@mui/x-charts/LineChart'

import type { RevenuePoint } from '~/data/revenue'

import { formatCurrency, formatCurrencyCompact } from '~/utils/format'

export type RevenueChartProps = {
  points: RevenuePoint[]
  height?: number
}

const LEGEND = [
  { id: 'revenue', label: 'Revenue', shape: 'bar' },
  { id: 'target', label: 'Target', shape: 'line' },
] as const

/**
 * 月次の売上と目標。
 *
 * 売上は量なので棒、目標は「越えたかどうか」を読む基準線なので線で
 * 置く。両方を棒にすると 2 色の棒が交互に並び、どちらが実績かを
 * 凡例と往復しないと読めない。軸は 1 本（どちらも円）。
 *
 * この部品は遅延読み込みする前提で分けてある。チャートのコードは
 * 大きく、画面の骨格や数値より先に必要になることは無い。
 */
export const RevenueChart = ({ points, height = 280 }: RevenueChartProps) => {
  const theme = useTheme()
  const revenueColor = theme.palette.primary.main
  const targetColor = theme.palette.text.secondary

  return (
    <Box>
      <Box
        component='ul'
        aria-label='Legend'
        sx={{
          display: 'flex',
          gap: 4,
          m: 0,
          p: 0,
          listStyle: 'none',
        }}>
        {LEGEND.map((item) => (
          <Box
            component='li'
            key={item.id}
            sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              aria-hidden='true'
              sx={
                item.shape === 'bar'
                  ? {
                      width: 10,
                      height: 10,
                      borderRadius: 0.5,
                      bgcolor: revenueColor,
                    }
                  : { width: 14, height: 2, bgcolor: targetColor }
              }
            />
            <Typography variant='caption' color='text.secondary'>
              {item.label}
            </Typography>
          </Box>
        ))}
      </Box>
      <ChartContainer
        height={height}
        margin={{ top: 16, right: 8, bottom: 4, left: 4 }}
        series={[
          {
            type: 'bar',
            id: 'revenue',
            label: 'Revenue',
            data: points.map((p) => p.revenue),
            color: revenueColor,
            valueFormatter: (v) => (v == null ? '' : formatCurrency(v)),
          },
          {
            type: 'line',
            id: 'target',
            label: 'Target',
            data: points.map((p) => p.target),
            color: targetColor,
            curve: 'linear',
            valueFormatter: (v) => (v == null ? '' : formatCurrency(v)),
          },
        ]}
        xAxis={[
          {
            id: 'month',
            scaleType: 'band',
            data: points.map((p) => p.label),
            categoryGapRatio: 0.45,
          },
        ]}
        yAxis={[
          {
            id: 'amount',
            min: 0,
            width: 52,
            valueFormatter: (v: number) => formatCurrencyCompact(v),
          },
        ]}
        sx={{
          // 軸線と目盛りは読む対象ではないので出さない（props 側で消している）
          '& .MuiChartsGrid-line': {
            stroke: theme.palette.divider,
            strokeDasharray: 'none',
          },
          '& .MuiChartsAxis-tickLabel': {
            fill: theme.palette.text.secondary,
            fontSize: 12,
          },
          '& .MuiLineElement-root': { strokeWidth: 2, strokeDasharray: '4 4' },
          '& .MuiMarkElement-root': {
            strokeWidth: 2,
            fill: theme.palette.background.paper,
          },
        }}>
        <ChartsGrid horizontal />
        <BarPlot borderRadius={4} />
        <LinePlot />
        <MarkPlot />
        <ChartsXAxis axisId='month' disableLine disableTicks />
        <ChartsYAxis axisId='amount' disableLine disableTicks />
        <ChartsAxisHighlight x='band' />
        <ChartsTooltip trigger='axis' />
      </ChartContainer>
    </Box>
  )
}
