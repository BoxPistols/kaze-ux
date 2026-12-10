import { Box } from '@mui/material'

import { TONE_SX, type StatusMeta } from '~/utils/statusMeta'

export type StatusBadgeProps = StatusMeta & {
  /** 先頭の点を出さない。優先度のように「状態」ではない分類に使う */
  plain?: boolean
  /**
   * 点の色を差し替える。地図のマーカーと同じ色にして、
   * 一覧の行と地図上の車両を目で対応づけるために使う
   */
  dotColor?: string
}

/**
 * 状態を示す小片。
 *
 * 塗りつぶしの強い色を一覧の全行に並べると、止まっている車両のような
 * 本当に見るべき行が埋もれる。淡い面 + 文字色に抑え、色に頼らず
 * 読めるよう必ず表示名を添える
 */
export const StatusBadge = ({
  label,
  tone,
  plain = false,
  dotColor,
}: StatusBadgeProps) => (
  <Box
    component='span'
    sx={{
      ...TONE_SX[tone],
      display: 'inline-flex',
      alignItems: 'center',
      gap: 1.5,
      px: 2,
      py: 0.5,
      borderRadius: 1,
      fontSize: 12,
      fontWeight: 700,
      lineHeight: 1.5,
      whiteSpace: 'nowrap',
    }}>
    {!plain && (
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
    )}
    {label}
  </Box>
)
