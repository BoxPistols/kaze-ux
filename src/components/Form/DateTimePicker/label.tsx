// 日付ピッカーのラベル。本体（index.tsx）と読み込み中の骨組み
// （LazyDateTimePicker.tsx）で共有する。別々に書くと、読み込みの前後で
// 間隔や必須マークの位置が食い違い、切り替わる瞬間に崩れる
import { Box } from '@mui/material'
import { styled } from '@mui/material/styles'


import { FIELD_LABEL_LINE_HEIGHT, FIELD_TEXT_GAP } from '@/themes/field'
import { fontSizesVariant } from '@/themes/typography'

import type { SxProps, Theme } from '@mui/material/styles'

export const LabelContainer = styled(Box)({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  marginBottom: FIELD_TEXT_GAP,
})

export const RequiredMark = styled('span')(({ theme }) => ({
  color: theme.palette.error.main,
  marginRight: theme.spacing(1),
}))

/**
 * ほかの DS の入力部品（CustomTextField 等）と同じラベル:
 * 太字、欄の size に応じた大きさ、InputLabel と同じ行の高さ
 */
export const labelSx = (size: 'small' | 'medium'): SxProps<Theme> => ({
  fontWeight: 700,
  fontSize: size === 'small' ? fontSizesVariant.sm : fontSizesVariant.md,
  color: 'text.primary',
  // 行の高さが違うと、隣の欄と枠の上端がずれる
  lineHeight: FIELD_LABEL_LINE_HEIGHT,
})
