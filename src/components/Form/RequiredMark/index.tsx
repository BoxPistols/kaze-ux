import { Box } from '@mui/material'

interface RequiredMarkProps {
  /** 付ける欄の大きさ */
  size?: 'small' | 'medium'
}

const MARK_SCALE = { small: '1.3em', medium: '1.5em' } as const

/**
 * 入力欄のラベルの先頭に置く「*」。
 * 必須であることは欄の側（aria-label / aria-required）が伝えるので、読み上げない。
 */
export const RequiredMark = ({ size = 'medium' }: RequiredMarkProps) => (
  <Box
    component='span'
    aria-hidden='true'
    sx={(theme) => ({
      // 記号も文字なので、面の色ではなく前景用の赤を使う
      color: theme.palette.error.textContrast ?? theme.palette.error.main,
      fontSize: MARK_SCALE[size],
      // 行の高さに数えない。数えると必須の欄だけ枠が下がり、隣とそろわない
      lineHeight: 0,
      mr: 1,
    })}>
    *
  </Box>
)
