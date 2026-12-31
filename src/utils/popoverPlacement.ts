import type { PopoverProps } from '@mui/material'

/**
 * 画面の右寄りにあるボタンから、真下へ面を出すときの位置。
 * 右端を揃えて左へ広げるので、面が画面の外へはみ出さない
 */
export const belowRightEdge = {
  anchorOrigin: { horizontal: 'right', vertical: 'bottom' },
  transformOrigin: { horizontal: 'right', vertical: 'top' },
} as const satisfies Pick<PopoverProps, 'anchorOrigin' | 'transformOrigin'>
