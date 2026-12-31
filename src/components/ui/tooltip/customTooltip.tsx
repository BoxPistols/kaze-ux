import MuiTooltip, { type TooltipProps } from '@mui/material/Tooltip'
import { mergeSlotProps } from '@mui/material/utils'

import type { Theme } from '@mui/material/styles'

/**
 * 短い補足を出すツールチップ。矢印は既定で付ける。
 *
 * className と sx は、MUI のままだと children 側に渡る。
 * この部品では吹き出し側の見た目を変える口として扱う
 */
export const CustomTooltip = ({
  arrow = true,
  className,
  sx,
  slotProps,
  ...props
}: TooltipProps) => (
  <MuiTooltip
    {...props}
    arrow={arrow}
    slotProps={{
      ...slotProps,
      popper: mergeSlotProps(slotProps?.popper, { className, sx }),
      tooltip: mergeSlotProps(slotProps?.tooltip, {
        sx: {
          bgcolor: 'grey.700',
          color: ({ palette }: Theme) =>
            palette.getContrastText(palette.grey[700]),
          p: '8px',
        },
      }),
      arrow: mergeSlotProps(slotProps?.arrow, { sx: { color: 'grey.700' } }),
    }}
  />
)
