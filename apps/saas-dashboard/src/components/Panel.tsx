import { Box, Typography, type SxProps, type Theme } from '@mui/material'

import { Card } from '@/components/ui/Card'

export type PanelProps = {
  title: string
  /** 見出しの右に置く補足。件数や期間 */
  meta?: React.ReactNode
  /** 見出しの右端に置く操作。「View all」など */
  action?: React.ReactNode
  children: React.ReactNode
  /** 中身に余白を付けない（表や一覧を端まで敷くとき） */
  flush?: boolean
  sx?: SxProps<Theme>
}

/**
 * 画面を構成する 1 区画。
 *
 * 区画の見出しはページ見出し（h1）の下の階層なので h2 で置き、
 * 大きさは本文より一段だけ上げる。区画ごとに大きな見出しを置くと、
 * 数値や表より見出しが先に目に入ってしまう。
 */
export const Panel = ({
  title,
  meta,
  action,
  children,
  flush = false,
  sx,
}: PanelProps) => (
  <Card
    component='section'
    sx={[
      { display: 'flex', flexDirection: 'column', minWidth: 0 },
      ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
    ]}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: 5,
        pt: 4,
        pb: 3,
        minHeight: 56,
      }}>
      <Typography
        component='h2'
        sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.4 }}>
        {title}
      </Typography>
      {meta && (
        <Typography
          component='span'
          variant='body2'
          color='text.secondary'
          sx={{ fontSize: 13 }}>
          {meta}
        </Typography>
      )}
      {action && <Box sx={{ ml: 'auto', flexShrink: 0 }}>{action}</Box>}
    </Box>
    <Box sx={flush ? { minWidth: 0 } : { px: 5, pb: 5, minWidth: 0 }}>
      {children}
    </Box>
  </Card>
)
