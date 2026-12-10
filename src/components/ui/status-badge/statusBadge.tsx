// src/components/ui/status-badge/statusBadge.tsx
import { Box, type SxProps, type Theme } from '@mui/material'

import { ICON_SIZE } from '../icon'

/** 状態の意味。色そのものではなく意味で指定する */
export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

/** トーン → テーマトークン。面と文字は対で決める */
export const STATUS_TONE_SX: Record<
  StatusTone,
  { bgcolor: string; color: string }
> = {
  success: { bgcolor: 'success.lighter', color: 'success.textContrast' },
  warning: { bgcolor: 'warning.lighter', color: 'warning.textContrast' },
  error: { bgcolor: 'error.lighter', color: 'error.textContrast' },
  info: { bgcolor: 'info.lighter', color: 'info.textContrast' },
  neutral: { bgcolor: 'action.hover', color: 'text.secondary' },
}

export interface StatusBadgeProps {
  /** 表示名。色やアイコンが見えなくても状態が分かるよう必ず添える */
  label: string
  /** 状態の意味 */
  tone: StatusTone
  /**
   * 状態を表す絵（アイコン）。渡すと先頭の点の代わりに出る
   * （dotColor を渡したときは、図との対応を優先して点を出す）。
   * 同じ状態には画面をまたいで同じ絵を使う（絵と意味を 1 対 1 にする）
   */
  icon?: React.ReactNode
  /** 先頭の点もアイコンも出さない。優先度のように「状態」ではない分類に使う */
  plain?: boolean
  /**
   * 点の色を差し替える。地図のマーカーやグラフの系列と同じ色にして、
   * 一覧の行と図の要素を目で対応づけるために使う
   */
  dotColor?: string
  sx?: SxProps<Theme>
}

/**
 * 状態を示す小片。
 *
 * 塗りつぶしの強い色を一覧の全行に並べると、本当に見るべき行が埋もれる。
 * 淡い面 + 文字色に抑え、絵（アイコン）と表示名の両方で状態を伝える
 */
export const StatusBadge = ({
  label,
  tone,
  icon,
  plain = false,
  dotColor,
  sx,
}: StatusBadgeProps) => (
  <Box
    component='span'
    sx={[
      {
        ...STATUS_TONE_SX[tone],
        display: 'inline-flex',
        alignItems: 'center',
        gap: icon && !dotColor ? 1 : 1.5,
        px: 2,
        py: 0.5,
        borderRadius: 1,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
        // アイコンは文字と同じ色。寸法は「文字と並べる」役割の 16px
        '& .MuiSvgIcon-root': { fontSize: ICON_SIZE.inline, flexShrink: 0 },
      },
      ...(Array.isArray(sx) ? sx : [sx]),
    ]}>
    {!plain &&
      (icon && !dotColor ? (
        <Box
          component='span'
          aria-hidden='true'
          sx={{ display: 'inline-flex', alignItems: 'center' }}>
          {icon}
        </Box>
      ) : (
        <Box
          component='span'
          aria-hidden='true'
          sx={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            bgcolor: dotColor ?? 'currentColor',
            flexShrink: 0,
          }}
        />
      ))}
    {label}
  </Box>
)
